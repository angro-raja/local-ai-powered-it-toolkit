using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace ITKIT;

public sealed class LocalServer : IDisposable
{
    private const string Version = "4.0.0";
    private const int StandbyMinutes = 15;

    private HttpListener _listener;
    private CancellationTokenSource _cts;
    private readonly HttpClient _http = new(new HttpClientHandler { ServerCertificateCustomValidationCallback = (_, _, _, _) => true }) { Timeout = TimeSpan.FromSeconds(180) };
    private readonly string _ollamaBase = $"http://{Environment.GetEnvironmentVariable("OLLAMA_HOST") ?? "127.0.0.1"}:{Environment.GetEnvironmentVariable("OLLAMA_PORT") ?? "11434"}";

    // Standby tracking
    private int _activeStreams;
    private string _lastModel = "qwen3.5:9b";
    private DateTime _lastActivity = DateTime.UtcNow;
    private bool _unloadedForStandby;
    private Timer _standbyTimer;

    // CPU sampling
    private ulong _prevIdle, _prevKernel, _prevUser;
    [DllImport("kernel32.dll")] private static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
    [StructLayout(LayoutKind.Sequential)] private struct MemoryStatusEx
    {
        public uint dwLength, dwMemoryLoad;
        public ulong ullTotalPhys, ullAvailPhys, ullTotalPageFile, ullAvailPageFile, ullTotalVirtual, ullAvailVirtual, ullAvailExtendedVirtual;
    }
    [DllImport("kernel32.dll")] private static extern bool GlobalMemoryStatusEx(ref MemoryStatusEx m);

    // Packet capture state
    private readonly object _capLock = new();
    private readonly List<PacketRecord> _packets = new();
    private readonly ConcurrentDictionary<Guid, StreamWriter> _sseClients = new();
    private readonly HashSet<string> _seenSockets = new();
    private readonly Random _rng = new();
    private Timer _capTimer;
    private Process _tsharkProc;
    private string _capMode = "stopped";
    private string _capBackend = "none";
    private bool _capRunning;
    private int _nextPktId = 1;
    private uint _seqCounter = 1000;
    private DateTime _capStart = DateTime.UtcNow;
    private readonly string _tsharkBin;

    public string Url { get; private set; } = "http://127.0.0.1:8765/";

    public LocalServer()
    {
        _tsharkBin = DetectTshark();
        SampleCpu(); // prime baseline
        _standbyTimer = new Timer(_ =>
        {
            if (_activeStreams > 0 || _unloadedForStandby) return;
            if ((DateTime.UtcNow - _lastActivity).TotalMinutes >= StandbyMinutes)
            {
                _unloadedForStandby = true;
                _ = UnloadModelAsync(_lastModel);
            }
        }, null, 15000, 15000);
    }

    private static string DetectTshark()
    {
        foreach (var c in new[] { @"C:\Program Files\Wireshark\tshark.exe", @"C:\Program Files (x86)\Wireshark\tshark.exe" })
            if (File.Exists(c)) return c;
        return null;
    }

    public string Start()
    {
        _cts = new CancellationTokenSource();
        int port = 8765;
        for (int attempt = 0; attempt < 10; attempt++)
        {
            try
            {
                var tryUrl = $"http://127.0.0.1:{port}/";
                var l = new HttpListener();
                l.Prefixes.Add(tryUrl);
                l.Start();
                _listener = l;
                Url = tryUrl;
                break;
            }
            catch { port++; }
        }
        if (_listener == null) throw new InvalidOperationException("Could not bind local HTTP listener.");
        Task.Run(() => AcceptLoop(_cts.Token));
        return Url;
    }

    private async Task AcceptLoop(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested && _listener?.IsListening == true)
        {
            try
            {
                var ctx = await _listener.GetContextAsync();
                _ = Task.Run(() => HandleRequestAsync(ctx, ct), ct);
            }
            catch { break; }
        }
    }

    private async Task HandleRequestAsync(HttpListenerContext ctx, CancellationToken ct)
    {
        var req = ctx.Request;
        var res = ctx.Response;
        var path = req.Url?.AbsolutePath ?? "/";

        try
        {
            if (path == "/favicon.svg") { await WriteEmbeddedAsync(res, "assets.favicon.svg", "image/svg+xml; charset=utf-8"); return; }
            if (path == "/api/itkit/info") { await WriteJsonAsync(res, new { name = "ITKit", version = Version, runtime = "desktop-dotnet8", platform = "win32" }); return; }
            if (path == "/api/itkit/standby")
            {
                var rem = Math.Max(0, (int)Math.Ceiling(TimeSpan.FromMinutes(StandbyMinutes).TotalSeconds - (DateTime.UtcNow - _lastActivity).TotalSeconds));
                await WriteJsonAsync(res, new { version = Version, standbyMinutes = StandbyMinutes, activeStreams = _activeStreams, lastModel = _lastModel, unloadedForStandby = _unloadedForStandby, remainingSeconds = rem });
                return;
            }
            if (path == "/api/itkit/standby/unload" && req.HttpMethod == "POST")
            {
                _unloadedForStandby = true;
                await UnloadModelAsync(_lastModel);
                await WriteJsonAsync(res, new { ok = true, unloaded = _lastModel });
                return;
            }

            // System & Diagnostics APIs
            if (path == "/api/sys/overview") { await WriteJsonAsync(res, GetOverview()); return; }
            if (path == "/api/sys/disks") { await WriteJsonAsync(res, new { disks = GetDisks() }); return; }
            if (path == "/api/sys/processes") { await WriteJsonAsync(res, new { processes = GetProcesses() }); return; }
            if (path == "/api/sys/sockets") { await WriteJsonAsync(res, new { sockets = GetSockets() }); return; }
            if (path == "/api/sys/arp") { await WriteJsonAsync(res, new { entries = GetArp() }); return; }

            if (path == "/api/sys/ping" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                await WriteJsonAsync(res, await PingHostAsync(body.GetProperty("host").GetString(), body.TryGetProperty("count", out var c) ? c.GetInt32() : 4));
                return;
            }
            if (path == "/api/sys/dns" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                await WriteJsonAsync(res, await DnsLookupAsync(body.GetProperty("host").GetString()));
                return;
            }
            if (path == "/api/sys/portcheck" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                var ports = body.TryGetProperty("ports", out var pa) ? pa.EnumerateArray().Select(x => x.GetInt32()).ToList() : new() { 22, 53, 80, 443, 445, 3389 };
                await WriteJsonAsync(res, await ScanPortsAsync(body.GetProperty("host").GetString(), ports));
                return;
            }
            if (path == "/api/sys/tls" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                await WriteJsonAsync(res, await InspectTlsAsync(body.GetProperty("host").GetString(), body.TryGetProperty("port", out var p) ? p.GetInt32() : 443));
                return;
            }
            if (path == "/api/sys/http" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                await WriteJsonAsync(res, await InspectHttpAsync(body.GetProperty("url").GetString()));
                return;
            }
            if (path == "/api/homelab/probe" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                var host = body.GetProperty("host").GetString();
                var ports = body.TryGetProperty("ports", out var pa) ? pa.EnumerateArray().Select(x => x.GetInt32()).ToList() : new() { 22, 80, 443 };
                var httpUrl = body.TryGetProperty("httpUrl", out var hu) ? hu.GetString() : "";
                await WriteJsonAsync(res, await ProbeHomelabHostAsync(host, ports, httpUrl));
                return;
            }
            if (path == "/api/homelab/proxmox" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                var url = body.GetProperty("url").GetString();
                var token = body.TryGetProperty("token", out var tk) ? tk.GetString() : "";
                await WriteJsonAsync(res, await QueryProxmoxAsync(url, token));
                return;
            }
            if (path == "/api/homelab/glances" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                var url = body.GetProperty("url").GetString();
                await WriteJsonAsync(res, await QueryGlancesAsync(url));
                return;
            }

            // Packet Analyzer APIs
            if (path == "/api/capture/status") { await WriteJsonAsync(res, GetCaptureStatus()); return; }
            if (path == "/api/capture/packets")
            {
                List<PacketRecord> snap;
                lock (_capLock) snap = _packets.ToList();
                await WriteJsonAsync(res, new { packets = snap, status = GetCaptureStatus() });
                return;
            }
            if (path == "/api/capture/stream") { await HandleSseAsync(res, ct); return; }
            if (path == "/api/capture/start" && req.HttpMethod == "POST")
            {
                var body = await ReadJsonAsync(req);
                var mode = body.TryGetProperty("mode", out var m) ? m.GetString() : "sockets";
                var iface = body.TryGetProperty("iface", out var i) ? i.GetString() : "1";
                StartCapture(mode, iface);
                await WriteJsonAsync(res, GetCaptureStatus());
                return;
            }
            if (path == "/api/capture/stop" && req.HttpMethod == "POST") { StopCapture(); await WriteJsonAsync(res, GetCaptureStatus()); return; }
            if (path == "/api/capture/clear" && req.HttpMethod == "POST") { ClearCapture(); await WriteJsonAsync(res, new { ok = true }); return; }
            if (path == "/api/capture/import" && req.HttpMethod == "POST")
            {
                using var ms = new MemoryStream();
                await req.InputStream.CopyToAsync(ms);
                StopCapture();
                var parsed = PcapCodec.ParsePcap(ms.ToArray());
                lock (_capLock) { _packets.Clear(); _packets.AddRange(parsed); _nextPktId = parsed.Count + 1; }
                Broadcast(new { type = "bulk", packets = parsed });
                await WriteJsonAsync(res, new { ok = true, count = parsed.Count });
                return;
            }
            if (path == "/api/capture/export")
            {
                byte[] pcap;
                lock (_capLock) pcap = PcapCodec.BuildPcap(_packets);
                res.StatusCode = 200;
                res.ContentType = "application/vnd.tcpdump.pcap";
                res.AddHeader("Content-Disposition", "attachment; filename=\"itkit-capture.pcap\"");
                res.ContentLength64 = pcap.Length;
                await res.OutputStream.WriteAsync(pcap);
                res.Close();
                return;
            }

            // Ollama Proxy
            if (path.StartsWith("/api/")) { await ProxyOllamaAsync(req, res, ct); return; }

            // Embedded UI Assets
            var asset = path == "/" || path == "/index.html" ? ("assets.index.html", "text/html; charset=utf-8")
                : path == "/styles.css" ? ("assets.styles.css", "text/css; charset=utf-8")
                : path == "/themes.css" ? ("assets.themes.css", "text/css; charset=utf-8")
                : path == "/data.js" ? ("assets.data.js", "application/javascript; charset=utf-8")
                : path == "/packet-analyzer.js" ? ("assets.packet-analyzer.js", "application/javascript; charset=utf-8")
                : path == "/homelab.js" ? ("assets.homelab.js", "application/javascript; charset=utf-8")
                : path == "/layout-engine.js" ? ("assets.layout-engine.js", "application/javascript; charset=utf-8")
                : path == "/app.js" ? ("assets.app.js", "application/javascript; charset=utf-8")
                : (null, null);

            if (asset.Item1 != null) { await WriteEmbeddedAsync(res, asset.Item1, asset.Item2); return; }
            res.StatusCode = 404; res.Close();
        }
        catch (Exception ex)
        {
            try { res.StatusCode = 400; await WriteJsonAsync(res, new { error = ex.Message }); } catch { }
        }
    }

    private static async Task WriteEmbeddedAsync(HttpListenerResponse res, string name, string mime)
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (s == null) { res.StatusCode = 404; res.Close(); return; }
        res.StatusCode = 200;
        res.ContentType = mime;
        res.AddHeader("Cache-Control", "no-cache");
        await s.CopyToAsync(res.OutputStream);
        res.Close();
    }

    private static async Task WriteJsonAsync(HttpListenerResponse res, object obj)
    {
        var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(obj));
        res.ContentType = "application/json; charset=utf-8";
        res.AddHeader("Cache-Control", "no-store");
        res.ContentLength64 = bytes.Length;
        await res.OutputStream.WriteAsync(bytes);
        res.Close();
    }

    private static async Task<JsonElement> ReadJsonAsync(HttpListenerRequest req)
    {
        using var sr = new StreamReader(req.InputStream, Encoding.UTF8);
        var text = await sr.ReadToEndAsync();
        if (string.IsNullOrWhiteSpace(text)) text = "{}";
        using var doc = JsonDocument.Parse(text);
        return doc.RootElement.Clone();
    }

    private double SampleCpu()
    {
        if (!GetSystemTimes(out long i, out long k, out long u)) return 0;
        ulong idle = (ulong)i, kernel = (ulong)k, user = (ulong)u;
        ulong dIdle = idle - _prevIdle, dKernel = kernel - _prevKernel, dUser = user - _prevUser;
        _prevIdle = idle; _prevKernel = kernel; _prevUser = user;
        ulong total = dKernel + dUser;
        if (total == 0) return 0;
        return Math.Clamp(Math.Round((1.0 - (double)dIdle / total) * 100.0, 1), 0, 100);
    }

    private object GetOverview()
    {
        var mem = new MemoryStatusEx { dwLength = (uint)Marshal.SizeOf<MemoryStatusEx>() };
        GlobalMemoryStatusEx(ref mem);
        var sockets = GetSockets();
        var arp = GetArp();
        return new
        {
            hostname = Environment.MachineName,
            platform = $"Windows {Environment.OSVersion.Version}",
            arch = RuntimeInformation.OSArchitecture.ToString(),
            nodeVersion = $".NET {Environment.Version}",
            uptimeSec = Environment.TickCount64 / 1000,
            cpu = new { model = "Host CPU", cores = Environment.ProcessorCount, percent = SampleCpu() },
            memory = new
            {
                totalBytes = mem.ullTotalPhys,
                usedBytes = mem.ullTotalPhys - mem.ullAvailPhys,
                freeBytes = mem.ullAvailPhys,
                percent = Math.Round((double)(mem.ullTotalPhys - mem.ullAvailPhys) / Math.Max(1UL, mem.ullTotalPhys) * 100.0, 1)
            },
            network = new
            {
                interfaces = GetInterfaces(),
                totalSockets = sockets.Count,
                listeningSockets = sockets.Count(s => s.state == "LISTENING"),
                establishedSockets = sockets.Count(s => s.state == "ESTABLISHED"),
                timeWaitSockets = sockets.Count(s => s.state == "TIME_WAIT"),
                udpSockets = sockets.Count(s => s.proto == "UDP"),
                arpEntries = arp.Count
            },
            ts = DateTime.UtcNow.ToString("o")
        };
    }

    private static List<object> GetInterfaces()
    {
        var list = new List<object>();
        foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (ni.OperationalStatus != OperationalStatus.Up) continue;
            var ip = ni.GetIPProperties();
            var v4 = ip.UnicastAddresses.FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork);
            var v6 = ip.UnicastAddresses.FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetworkV6 && !a.Address.IsIPv6LinkLocal);
            if (v4 == null && v6 == null) continue;
            var mac = string.Join(":", ni.GetPhysicalAddress().GetAddressBytes().Select(b => b.ToString("x2")));
            list.Add(new
            {
                name = ni.Name,
                ipv4 = v4?.Address.ToString() ?? "",
                netmask = v4?.IPv4Mask?.ToString() ?? "",
                ipv6 = v6?.Address.ToString() ?? "",
                mac = string.IsNullOrEmpty(mac) ? "00:00:00:00:00:00" : mac,
                @internal = ni.NetworkInterfaceType == NetworkInterfaceType.Loopback
            });
        }
        return list;
    }

    private static List<object> GetDisks() => DriveInfo.GetDrives()
        .Where(d => d.IsReady && d.TotalSize > 0)
        .Select(d => (object)new
        {
            name = d.Name.TrimEnd('\\'),
            usedBytes = d.TotalSize - d.TotalFreeSpace,
            freeBytes = d.TotalFreeSpace,
            totalBytes = d.TotalSize,
            percent = Math.Round((double)(d.TotalSize - d.TotalFreeSpace) / d.TotalSize * 100.0, 1)
        }).ToList();

    private static List<object> GetProcesses() => Process.GetProcesses()
        .OrderByDescending(p => { try { return p.WorkingSet64; } catch { return 0; } })
        .Take(12)
        .Select(p =>
        {
            double cpu = 0, memMb = 0;
            try { cpu = Math.Round(p.TotalProcessorTime.TotalSeconds, 1); } catch { }
            try { memMb = Math.Round(p.WorkingSet64 / 1048576.0, 1); } catch { }
            return (object)new { name = p.ProcessName, pid = p.Id, cpu, memMb };
        }).ToList();

    private sealed record SocketRow(string proto, string local, string remote, string localAddr, int localPort, string remoteAddr, int remotePort, string state, int pid);

    private static List<SocketRow> GetSockets()
    {
        var list = new List<SocketRow>();
        var raw = RunCmd("netstat", "-ano");
        foreach (var line in raw.Split('\n'))
        {
            var m = Regex.Match(line.Trim(), @"^(TCP|UDP)\s+(\S+)\s+(\S+)\s+(\S+)?\s*(\d+)$", RegexOptions.IgnoreCase);
            if (!m.Success) continue;
            var proto = m.Groups[1].Value.ToUpperInvariant();
            var loc = m.Groups[2].Value;
            var rem = m.Groups[3].Value;
            var st = proto == "UDP" ? "STATELESS" : (m.Groups[4].Success ? m.Groups[4].Value : "UNKNOWN");
            int.TryParse(m.Groups[5].Value, out int pid);
            int li = loc.LastIndexOf(':'), ri = rem.LastIndexOf(':');
            int.TryParse(li >= 0 ? loc[(li + 1)..] : "0", out int lp);
            int.TryParse(ri >= 0 && !rem.Contains('*') ? rem[(ri + 1)..] : "0", out int rp);
            list.Add(new SocketRow(proto, loc, rem, li >= 0 ? loc[..li].Trim('[', ']') : loc, lp, ri >= 0 ? rem[..ri].Trim('[', ']') : rem, rp, st, pid));
        }
        return list;
    }

    private static List<object> GetArp()
    {
        var list = new List<object>();
        foreach (var line in RunCmd("arp", "-a").Split('\n'))
        {
            var m = Regex.Match(line.Trim(), @"^(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f]{2}(?:-[0-9a-f]{2}){5})\s+(\S+)$", RegexOptions.IgnoreCase);
            if (m.Success) list.Add(new { ip = m.Groups[1].Value, mac = m.Groups[2].Value.Replace('-', ':').ToLowerInvariant(), type = m.Groups[3].Value });
        }
        return list;
    }

    private static string RunCmd(string file, string args)
    {
        try
        {
            using var p = Process.Start(new ProcessStartInfo(file, args) { RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true });
            var output = p?.StandardOutput.ReadToEnd() ?? "";
            p?.WaitForExit(4000);
            return output;
        }
        catch { return ""; }
    }

    private static async Task<object> PingHostAsync(string host, int count)
    {
        if (string.IsNullOrWhiteSpace(host) || !Regex.IsMatch(host, @"^[a-zA-Z0-9._:-]+$")) throw new ArgumentException("Invalid host");
        count = Math.Clamp(count, 1, 10);
        using var ping = new Ping();
        var times = new List<long>();
        var sb = new StringBuilder();
        for (int i = 0; i < count; i++)
        {
            try
            {
                var rep = await ping.SendPingAsync(host, 1500);
                if (rep.Status == IPStatus.Success) { times.Add(rep.RoundtripTime); sb.AppendLine($"Reply from {rep.Address}: time={rep.RoundtripTime}ms TTL={rep.Options?.Ttl}"); }
                else sb.AppendLine($"Request failed: {rep.Status}");
            }
            catch (Exception ex) { sb.AppendLine($"Error: {ex.Message}"); }
        }
        return new
        {
            host,
            ok = times.Count > 0,
            sent = count,
            received = times.Count,
            lossPct = (int)Math.Round((count - times.Count) * 100.0 / count),
            minMs = times.Count > 0 ? (long?)times.Min() : null,
            avgMs = times.Count > 0 ? (double?)Math.Round(times.Average(), 2) : null,
            maxMs = times.Count > 0 ? (long?)times.Max() : null,
            raw = sb.ToString().Trim()
        };
    }

    private static async Task<object> DnsLookupAsync(string host)
    {
        if (string.IsNullOrWhiteSpace(host)) throw new ArgumentException("Invalid host");
        var entry = await Dns.GetHostEntryAsync(host);
        return new
        {
            host,
            aliases = entry.Aliases,
            addresses = entry.AddressList.Select(a => new { family = a.AddressFamily.ToString(), ip = a.ToString() }),
            ts = DateTime.UtcNow.ToString("o")
        };
    }

    private static async Task<object> ScanPortsAsync(string host, List<int> ports)
    {
        var tasks = ports.Distinct().Where(p => p is >= 1 and <= 65535).Take(64).Select(async port =>
        {
            var sw = Stopwatch.StartNew();
            try
            {
                using var tc = new TcpClient();
                using var cts = new CancellationTokenSource(1200);
                await tc.ConnectAsync(host, port, cts.Token);
                return new { port, open = true, latencyMs = sw.ElapsedMilliseconds, reason = "OPEN" };
            }
            catch (OperationCanceledException) { return new { port, open = false, latencyMs = sw.ElapsedMilliseconds, reason = "TIMEOUT" }; }
            catch (SocketException ex) { return new { port, open = false, latencyMs = sw.ElapsedMilliseconds, reason = ex.SocketErrorCode.ToString() }; }
        });
        var results = await Task.WhenAll(tasks);
        return new { host, checkedCount = results.Length, openCount = results.Count(r => r.open), results };
    }

    private static async Task<object> InspectTlsAsync(string host, int port)
    {
        var sw = Stopwatch.StartNew();
        using var tc = new TcpClient();
        await tc.ConnectAsync(host, Math.Clamp(port, 1, 65535));
        bool authorized = true; string authErr = null;
        using var ssl = new SslStream(tc.GetStream(), false, (_, _, _, errors) =>
        {
            if (errors != SslPolicyErrors.None) { authorized = false; authErr = errors.ToString(); }
            return true;
        });
        await ssl.AuthenticateAsClientAsync(host);
        var cert = new System.Security.Cryptography.X509Certificates.X509Certificate2(ssl.RemoteCertificate!);
        int daysLeft = (int)Math.Floor((cert.NotAfter.ToUniversalTime() - DateTime.UtcNow).TotalDays);
        return new
        {
            host, port, latencyMs = sw.ElapsedMilliseconds, authorized, authError = authErr,
            protocol = ssl.SslProtocol.ToString(),
            cipher = ssl.NegotiatedCipherSuite.ToString(),
            subject = new { CN = cert.GetNameInfo(System.Security.Cryptography.X509Certificates.X509NameType.SimpleName, false) },
            issuer = new { O = cert.Issuer },
            validFrom = cert.NotBefore.ToUniversalTime().ToString("o"),
            validTo = cert.NotAfter.ToUniversalTime().ToString("o"),
            daysLeft,
            expired = daysLeft < 0,
            serialNumber = cert.SerialNumber,
            fingerprint256 = cert.GetCertHashString(System.Security.Cryptography.HashAlgorithmName.SHA256),
            san = Array.Empty<string>()
        };
    }

    private async Task<object> InspectHttpAsync(string rawUrl)
    {
        var url = rawUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || rawUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ? rawUrl : "https://" + rawUrl;
        var sw = Stopwatch.StartNew();
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.TryAddWithoutValidation("User-Agent", "ITKit/3.0");
        using var resp = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead);
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var h in resp.Headers) headers[h.Key] = string.Join(", ", h.Value);
        foreach (var h in resp.Content.Headers) headers[h.Key] = string.Join(", ", h.Value);
        var checks = new[]
        {
            new { header = "strict-transport-security", label = "HSTS", ok = headers.ContainsKey("strict-transport-security") },
            new { header = "content-security-policy", label = "CSP", ok = headers.ContainsKey("content-security-policy") },
            new { header = "x-frame-options", label = "X-Frame-Options", ok = headers.ContainsKey("x-frame-options") },
            new { header = "x-content-type-options", label = "X-Content-Type-Options", ok = headers.ContainsKey("x-content-type-options") },
            new { header = "referrer-policy", label = "Referrer-Policy", ok = headers.ContainsKey("referrer-policy") },
            new { header = "permissions-policy", label = "Permissions-Policy", ok = headers.ContainsKey("permissions-policy") }
        };
        int score = (int)Math.Round(checks.Count(c => c.ok) * 100.0 / checks.Length);
        return new { url, statusCode = (int)resp.StatusCode, statusMessage = resp.ReasonPhrase ?? "", latencyMs = sw.ElapsedMilliseconds, httpVersion = resp.Version.ToString(), headers, securityScore = score, securityChecks = checks };
    }

    private async Task<object> ProbeHomelabHostAsync(string host, List<int> ports, string httpUrl)
    {
        if (string.IsNullOrWhiteSpace(host)) throw new ArgumentException("Invalid host");
        var pingRes = await PingHostAsync(host, 2);
        var portRes = await ScanPortsAsync(host, ports);
        object httpRes = null;
        if (!string.IsNullOrWhiteSpace(httpUrl))
        {
            try { httpRes = await InspectHttpAsync(httpUrl); }
            catch (Exception ex) { httpRes = new { error = ex.Message }; }
        }
        return new { host, ping = pingRes, ports = portRes, http = httpRes, ts = DateTime.UtcNow.ToString("o") };
    }

    private async Task<object> QueryProxmoxAsync(string baseUrl, string apiToken)
    {
        if (string.IsNullOrWhiteSpace(baseUrl) || string.IsNullOrWhiteSpace(apiToken))
            throw new ArgumentException("Proxmox URL and PVEAPIToken required");
        var clean = baseUrl.TrimEnd('/');
        if (!clean.StartsWith("http", StringComparison.OrdinalIgnoreCase)) clean = "https://" + clean;
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{clean}/api2/json/cluster/resources");
        req.Headers.TryAddWithoutValidation("Authorization", apiToken.StartsWith("PVEAPIToken=", StringComparison.OrdinalIgnoreCase) ? apiToken : $"PVEAPIToken={apiToken}");
        using var resp = await _http.SendAsync(req);
        var body = await resp.Content.ReadAsStringAsync();
        if (!resp.IsSuccessStatusCode) throw new InvalidOperationException($"Proxmox HTTP {(int)resp.StatusCode}");
        using var doc = JsonDocument.Parse(body);
        var items = doc.RootElement.GetProperty("data").EnumerateArray().ToList();
        var nodes = items.Where(x => x.TryGetProperty("type", out var t) && t.GetString() == "node").Select(n => new
        {
            name = n.TryGetProperty("node", out var nm) ? nm.GetString() : "node",
            status = n.TryGetProperty("status", out var st) ? st.GetString() : "unknown",
            cpuPct = n.TryGetProperty("cpu", out var cp) ? Math.Round(cp.GetDouble() * 100, 1) : 0,
            memUsed = n.TryGetProperty("mem", out var mu) ? mu.GetInt64() : 0,
            memMax = n.TryGetProperty("maxmem", out var mm) ? mm.GetInt64() : 1,
            diskUsed = n.TryGetProperty("disk", out var du) ? du.GetInt64() : 0,
            diskMax = n.TryGetProperty("maxdisk", out var dm) ? dm.GetInt64() : 1,
            uptimeSec = n.TryGetProperty("uptime", out var up) ? up.GetInt64() : 0
        }).ToList();
        var guests = items.Where(x => x.TryGetProperty("type", out var t) && (t.GetString() == "qemu" || t.GetString() == "lxc")).Select(g => new
        {
            vmid = g.TryGetProperty("vmid", out var id) ? id.GetInt32() : 0,
            name = g.TryGetProperty("name", out var nm) ? nm.GetString() : "vm",
            type = g.TryGetProperty("type", out var ty) ? ty.GetString() : "qemu",
            status = g.TryGetProperty("status", out var st) ? st.GetString() : "stopped",
            cpuPct = g.TryGetProperty("cpu", out var cp) ? Math.Round(cp.GetDouble() * 100, 1) : 0
        }).ToList();
        return new { ok = true, nodes, guests, ts = DateTime.UtcNow.ToString("o") };
    }

    private async Task<object> QueryGlancesAsync(string url)
    {
        if (string.IsNullOrWhiteSpace(url)) throw new ArgumentException("Glances URL required");
        var clean = url.TrimEnd('/');
        if (!clean.StartsWith("http", StringComparison.OrdinalIgnoreCase)) clean = "http://" + clean;
        var endpoint = clean.Contains("/api/") ? clean : $"{clean}/api/4/quicklook";
        var body = await _http.GetStringAsync(endpoint);
        using var doc = JsonDocument.Parse(body);
        var root = doc.RootElement;
        double cpu = root.TryGetProperty("cpu", out var cp) && cp.ValueKind == JsonValueKind.Number ? cp.GetDouble() : 0;
        double mem = root.TryGetProperty("mem", out var mm) && mm.ValueKind == JsonValueKind.Number ? mm.GetDouble() : 0;
        double swap = root.TryGetProperty("swap", out var sw) && sw.ValueKind == JsonValueKind.Number ? sw.GetDouble() : 0;
        return new { ok = true, cpuPct = Math.Round(cpu, 1), memPct = Math.Round(mem, 1), swapPct = Math.Round(swap, 1), endpoint, ts = DateTime.UtcNow.ToString("o") };
    }

    // --- Packet Analyzer Engine ---
    private object GetCaptureStatus() => new
    {
        running = _capRunning, mode = _capMode, backend = _capBackend,
        packetCount = _packets.Count, tsharkAvailable = _tsharkBin != null,
        tsharkPath = _tsharkBin, interfaces = Array.Empty<object>()
    };

    private void Broadcast(object payload)
    {
        var line = $"data: {JsonSerializer.Serialize(payload)}\n\n";
        foreach (var kv in _sseClients)
        {
            try { kv.Value.Write(line); kv.Value.Flush(); }
            catch { _sseClients.TryRemove(kv.Key, out _); }
        }
    }

    private async Task HandleSseAsync(HttpListenerResponse res, CancellationToken ct)
    {
        res.StatusCode = 200;
        res.ContentType = "text/event-stream; charset=utf-8";
        res.AddHeader("Cache-Control", "no-cache");
        var id = Guid.NewGuid();
        var sw = new StreamWriter(res.OutputStream, new UTF8Encoding(false)) { AutoFlush = true };
        _sseClients[id] = sw;
        await sw.WriteAsync($"data: {JsonSerializer.Serialize(new { type = "status", running = _capRunning, mode = _capMode, backend = _capBackend, packetCount = _packets.Count, tsharkAvailable = _tsharkBin != null })}\n\n");
        try { await Task.Delay(Timeout.Infinite, ct); } catch { }
        _sseClients.TryRemove(id, out _);
    }

    private void PushPacket(PacketRecord rec)
    {
        lock (_capLock)
        {
            rec.id = _nextPktId++;
            rec.relTime = Math.Round((DateTime.UtcNow - _capStart).TotalSeconds, 4);
            _packets.Add(rec);
            if (_packets.Count > 1500) _packets.RemoveRange(0, _packets.Count - 1500);
        }
        Broadcast(new { type = "packet", packet = rec });
    }

    private void ClearCapture()
    {
        lock (_capLock) { _packets.Clear(); _nextPktId = 1; _capStart = DateTime.UtcNow; _seenSockets.Clear(); }
        Broadcast(new { type = "clear" });
    }

    private void StopCapture()
    {
        _capTimer?.Dispose(); _capTimer = null;
        try { _tsharkProc?.Kill(); } catch { }
        _tsharkProc = null;
        _capRunning = false; _capMode = "stopped"; _capBackend = "none";
        Broadcast(new { type = "status", running = false, mode = "stopped", backend = "none", packetCount = _packets.Count, tsharkAvailable = _tsharkBin != null });
    }

    private void StartCapture(string mode, string iface)
    {
        StopCapture();
        _capStart = DateTime.UtcNow;
        _seenSockets.Clear();
        _capRunning = true;

        if (mode == "sockets")
        {
            _capMode = "sockets"; _capBackend = "Live Sockets (Zero-Dep)";
            _capTimer = new Timer(_ => EmitSockets(), null, 0, 1600);
        }
        else
        {
            _capMode = "sim"; _capBackend = "Simulated Lab (Demo)";
            for (int i = 0; i < 6; i++) EmitSimulated();
            _capTimer = new Timer(_ => EmitSimulated(), null, 650, 650);
        }
        Broadcast(new { type = "status", running = _capRunning, mode = _capMode, backend = _capBackend, packetCount = _packets.Count, tsharkAvailable = _tsharkBin != null });
    }

    private void EmitSockets()
    {
        try
        {
            int added = 0;
            foreach (var s in GetSockets())
            {
                if (s.state == "LISTENING" || added >= 10) continue;
                var src = s.localAddr is "0.0.0.0" or "::" ? "127.0.0.1" : s.localAddr;
                var dst = s.remoteAddr is "0.0.0.0" or "::" or "*" ? "127.0.0.1" : s.remoteAddr;
                if (!Regex.IsMatch(src, @"^\d+\.\d+\.\d+\.\d+$") || !Regex.IsMatch(dst, @"^\d+\.\d+\.\d+\.\d+$")) continue;
                var key = $"{s.proto}|{src}:{s.localPort}|{dst}:{s.remotePort}|{s.state}|{s.pid}";
                lock (_seenSockets) { if (!_seenSockets.Add(key)) continue; }
                var note = Encoding.UTF8.GetBytes($"FLOW {s.state} PID={s.pid}");
                var l4 = s.proto == "TCP" ? PcapCodec.BuildTcp(s.localPort, s.remotePort, _seqCounter += 64, 1, 0x18, note) : PcapCodec.BuildUdp(s.localPort, s.remotePort, note);
                var frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4(src, dst, s.proto == "TCP" ? PcapCodec.ProtoTcp : PcapCodec.ProtoUdp, l4));
                var rec = PcapCodec.DecodeEthernet(frame, "live-socket");
                rec.info = $"[PID {s.pid} · {s.state}] {rec.info}";
                PushPacket(rec);
                added++;
            }
        }
        catch { }
    }

    private void EmitSimulated()
    {
        double pick = _rng.NextDouble();
        int sp = 49152 + _rng.Next(14000);
        byte[] frame;
        if (pick < 0.22)
        {
            var domains = new[] { "api.github.com", "ollama.local", "cloudflare-dns.com", "registry.npmjs.org" };
            var resp = _rng.NextDouble() > 0.5;
            var dns = PcapCodec.BuildDns(domains[_rng.Next(domains.Length)], resp);
            var l4 = PcapCodec.BuildUdp(resp ? 53 : sp, resp ? sp : 53, dns);
            frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4(resp ? "1.1.1.1" : "10.0.10.20", resp ? "10.0.10.20" : "1.1.1.1", PcapCodec.ProtoUdp, l4));
        }
        else if (pick < 0.42)
        {
            var http = Encoding.ASCII.GetBytes("GET /api/v1/health HTTP/1.1\r\nHost: srv-01.internal\r\nUser-Agent: ITKit/3.0\r\n\r\n");
            var l4 = PcapCodec.BuildTcp(sp, 80, _seqCounter += 120, 441, 0x18, http);
            frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4("10.0.10.20", "10.0.10.50", PcapCodec.ProtoTcp, l4));
        }
        else if (pick < 0.62)
        {
            var tls = new byte[37]; tls[0] = 0x17; tls[1] = 0x03; tls[2] = 0x03; tls[4] = 0x20;
            var l4 = PcapCodec.BuildTcp(sp, 443, _seqCounter += 240, 882, 0x18, tls);
            frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4("10.0.10.20", "140.82.121.4", PcapCodec.ProtoTcp, l4));
        }
        else if (pick < 0.74)
        {
            var req = _rng.NextDouble() > 0.5;
            frame = PcapCodec.BuildArp((ushort)(req ? 1 : 2), "02:a1:b2:c3:d4:01", req ? "10.0.10.20" : "10.0.10.1", req ? "ff:ff:ff:ff:ff:ff" : "02:a1:b2:c3:d4:01", req ? "10.0.10.1" : "10.0.10.20");
        }
        else if (pick < 0.84)
        {
            var req = _rng.NextDouble() > 0.5;
            frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4(req ? "10.0.10.20" : "10.0.10.1", req ? "10.0.10.1" : "10.0.10.20", PcapCodec.ProtoIcmp, PcapCodec.BuildIcmp((byte)(req ? 8 : 0), 0x04d2, (ushort)_nextPktId)));
        }
        else if (pick < 0.93)
        {
            var ssh = Encoding.ASCII.GetBytes("SSH-2.0-OpenSSH_9.6p1 Ubuntu\r\n");
            frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4("10.0.10.20", "10.0.10.10", PcapCodec.ProtoTcp, PcapCodec.BuildTcp(sp, 22, _seqCounter += 64, 1, 0x18, ssh)));
        }
        else
        {
            var rst = _rng.NextDouble() > 0.4;
            var l4 = PcapCodec.BuildTcp(rst ? 443 : sp, rst ? sp : 4444, _seqCounter++, 0, (byte)(rst ? 0x04 : 0x02), null);
            frame = PcapCodec.BuildEthernet("02:a1:b2:c3:d4:01", "02:e5:f6:a7:b8:02", PcapCodec.EthIpv4, PcapCodec.BuildIpv4(rst ? "198.51.100.77" : "10.0.10.20", rst ? "10.0.10.20" : "203.0.113.42", PcapCodec.ProtoTcp, l4));
        }
        PushPacket(PcapCodec.DecodeEthernet(frame, "simulated-lab"));
    }

    private async Task UnloadModelAsync(string model)
    {
        try
        {
            using var content = new StringContent(JsonSerializer.Serialize(new { model, keep_alive = 0, prompt = "" }), Encoding.UTF8, "application/json");
            await _http.PostAsync($"{_ollamaBase}/api/generate", content);
        }
        catch { }
    }

    private async Task ProxyOllamaAsync(HttpListenerRequest req, HttpListenerResponse res, CancellationToken ct)
    {
        var target = $"{_ollamaBase}{req.RawUrl}";
        using var msg = new HttpRequestMessage(new HttpMethod(req.HttpMethod), target);
        bool isGen = req.HttpMethod == "POST" && (req.Url?.AbsolutePath == "/api/generate" || req.Url?.AbsolutePath == "/api/chat");
        if (isGen)
        {
            using var sr = new StreamReader(req.InputStream, Encoding.UTF8);
            var body = await sr.ReadToEndAsync();
            try
            {
                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.TryGetProperty("model", out var m) && m.GetString() is string mn) _lastModel = mn;
            }
            catch { }
            msg.Content = new StringContent(body, Encoding.UTF8, "application/json");
            Interlocked.Increment(ref _activeStreams);
            _unloadedForStandby = false;
            _lastActivity = DateTime.UtcNow;
        }
        try
        {
            using var resp = await _http.SendAsync(msg, HttpCompletionOption.ResponseHeadersRead, ct);
            res.StatusCode = (int)resp.StatusCode;
            res.ContentType = resp.Content.Headers.ContentType?.ToString() ?? "application/json; charset=utf-8";
            res.AddHeader("Cache-Control", "no-cache");
            await using var stream = await resp.Content.ReadAsStreamAsync(ct);
            await stream.CopyToAsync(res.OutputStream, ct);
        }
        catch (Exception ex)
        {
            res.StatusCode = 502;
            await WriteJsonAsync(res, new { error = ex.Message });
        }
        finally
        {
            if (isGen) { Interlocked.Decrement(ref _activeStreams); _lastActivity = DateTime.UtcNow; }
            try { res.Close(); } catch { }
        }
    }

    public void Dispose()
    {
        StopCapture();
        _standbyTimer?.Dispose();
        _cts?.Cancel();
        try { _listener?.Stop(); _listener?.Close(); } catch { }
        _http.Dispose();
    }
}
