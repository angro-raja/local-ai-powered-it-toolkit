using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;

namespace ITKIT;

public sealed class PacketRecord
{
    public int id { get; set; }
    public string ts { get; set; } = "";
    public double relTime { get; set; }
    public string source { get; set; } = "";
    public string src { get; set; } = "";
    public string dst { get; set; } = "";
    public int? srcPort { get; set; }
    public int? dstPort { get; set; }
    public string protocol { get; set; } = "ETH";
    public int length { get; set; }
    public string info { get; set; } = "";
    public List<string> flags { get; set; } = new();
    public List<string> alerts { get; set; } = new();
    public List<LayerInfo> layers { get; set; } = new();
    public string payloadText { get; set; } = "";
    public string hex { get; set; } = "";
}

public sealed class LayerInfo
{
    public string name { get; set; } = "";
    public List<string[]> fields { get; set; } = new();
}

public static class PcapCodec
{
    public const ushort EthIpv4 = 0x0800;
    public const ushort EthArp = 0x0806;
    public const byte ProtoIcmp = 1;
    public const byte ProtoTcp = 6;
    public const byte ProtoUdp = 17;

    private static readonly Random Rng = new();

    private static byte[] MacBytes(string mac)
    {
        var parts = (mac ?? "02:00:00:00:00:01").Split(':');
        var res = new byte[6];
        for (int i = 0; i < 6 && i < parts.Length; i++)
            res[i] = Convert.ToByte(parts[i], 16);
        return res;
    }

    private static string BytesToMac(byte[] b, int o) =>
        $"{b[o]:x2}:{b[o + 1]:x2}:{b[o + 2]:x2}:{b[o + 3]:x2}:{b[o + 4]:x2}:{b[o + 5]:x2}";

    private static byte[] Ip4Bytes(string ip)
    {
        if (IPAddress.TryParse(ip, out var addr) && addr.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
            return addr.GetAddressBytes();
        return new byte[] { 127, 0, 0, 1 };
    }

    private static string BytesToIp4(byte[] b, int o) => $"{b[o]}.{b[o + 1]}.{b[o + 2]}.{b[o + 3]}";

    private static ushort ReadU16BE(byte[] b, int o) => (ushort)((b[o] << 8) | b[o + 1]);
    private static uint ReadU32BE(byte[] b, int o) =>
        ((uint)b[o] << 24) | ((uint)b[o + 1] << 16) | ((uint)b[o + 2] << 8) | b[o + 3];

    private static void WriteU16BE(byte[] b, int o, ushort v) { b[o] = (byte)(v >> 8); b[o + 1] = (byte)v; }
    private static void WriteU32BE(byte[] b, int o, uint v)
    {
        b[o] = (byte)(v >> 24); b[o + 1] = (byte)(v >> 16); b[o + 2] = (byte)(v >> 8); b[o + 3] = (byte)v;
    }

    private static ushort Checksum(byte[] buf)
    {
        uint sum = 0;
        for (int i = 0; i < buf.Length; i += 2)
            sum += i + 1 < buf.Length ? ReadU16BE(buf, i) : (uint)(buf[i] << 8);
        while ((sum >> 16) != 0) sum = (sum & 0xffff) + (sum >> 16);
        return (ushort)(~sum & 0xffff);
    }

    public static byte[] BuildEthernet(string srcMac, string dstMac, ushort etherType, byte[] payload)
    {
        var frame = new byte[14 + payload.Length];
        Buffer.BlockCopy(MacBytes(dstMac), 0, frame, 0, 6);
        Buffer.BlockCopy(MacBytes(srcMac), 0, frame, 6, 6);
        WriteU16BE(frame, 12, etherType);
        Buffer.BlockCopy(payload, 0, frame, 14, payload.Length);
        return frame;
    }

    public static byte[] BuildArp(ushort op, string srcMac, string srcIp, string dstMac, string dstIp)
    {
        var arp = new byte[28];
        WriteU16BE(arp, 0, 1); WriteU16BE(arp, 2, 0x0800);
        arp[4] = 6; arp[5] = 4; WriteU16BE(arp, 6, op);
        Buffer.BlockCopy(MacBytes(srcMac), 0, arp, 8, 6);
        Buffer.BlockCopy(Ip4Bytes(srcIp), 0, arp, 14, 4);
        Buffer.BlockCopy(MacBytes(op == 1 ? "00:00:00:00:00:00" : dstMac), 0, arp, 18, 6);
        Buffer.BlockCopy(Ip4Bytes(dstIp), 0, arp, 24, 4);
        return BuildEthernet(srcMac, dstMac, EthArp, arp);
    }

    public static byte[] BuildIpv4(string srcIp, string dstIp, byte proto, byte[] payload, ushort id = 0x1000)
    {
        var hdr = new byte[20];
        hdr[0] = 0x45; hdr[8] = 64; hdr[9] = proto;
        WriteU16BE(hdr, 2, (ushort)(20 + payload.Length));
        WriteU16BE(hdr, 4, id); WriteU16BE(hdr, 6, 0x4000);
        Buffer.BlockCopy(Ip4Bytes(srcIp), 0, hdr, 12, 4);
        Buffer.BlockCopy(Ip4Bytes(dstIp), 0, hdr, 16, 4);
        WriteU16BE(hdr, 10, Checksum(hdr));
        var full = new byte[20 + payload.Length];
        Buffer.BlockCopy(hdr, 0, full, 0, 20);
        Buffer.BlockCopy(payload, 0, full, 20, payload.Length);
        return full;
    }

    public static byte[] BuildTcp(int srcPort, int dstPort, uint seq, uint ack, byte flags, byte[] payload)
    {
        payload ??= Array.Empty<byte>();
        var seg = new byte[20 + payload.Length];
        WriteU16BE(seg, 0, (ushort)srcPort);
        WriteU16BE(seg, 2, (ushort)dstPort);
        WriteU32BE(seg, 4, seq); WriteU32BE(seg, 8, ack);
        seg[12] = 0x50; seg[13] = flags; WriteU16BE(seg, 14, 64240);
        if (payload.Length > 0) Buffer.BlockCopy(payload, 0, seg, 20, payload.Length);
        return seg;
    }

    public static byte[] BuildUdp(int srcPort, int dstPort, byte[] payload)
    {
        payload ??= Array.Empty<byte>();
        var dg = new byte[8 + payload.Length];
        WriteU16BE(dg, 0, (ushort)srcPort);
        WriteU16BE(dg, 2, (ushort)dstPort);
        WriteU16BE(dg, 4, (ushort)(8 + payload.Length));
        if (payload.Length > 0) Buffer.BlockCopy(payload, 0, dg, 8, payload.Length);
        return dg;
    }

    public static byte[] BuildIcmp(byte type, ushort id, ushort seq)
    {
        var pay = Encoding.ASCII.GetBytes("itkit-ping-probe");
        var pkt = new byte[8 + pay.Length];
        pkt[0] = type; WriteU16BE(pkt, 4, id); WriteU16BE(pkt, 6, seq);
        Buffer.BlockCopy(pay, 0, pkt, 8, pay.Length);
        WriteU16BE(pkt, 2, Checksum(pkt));
        return pkt;
    }

    public static byte[] BuildDns(string domain, bool isResponse, string ip = "140.82.121.6")
    {
        using var ms = new MemoryStream();
        var hdr = new byte[12];
        WriteU16BE(hdr, 0, (ushort)Rng.Next(1, 65535));
        WriteU16BE(hdr, 2, (ushort)(isResponse ? 0x8180 : 0x0100));
        WriteU16BE(hdr, 4, 1);
        if (isResponse) WriteU16BE(hdr, 6, 1);
        ms.Write(hdr, 0, hdr.Length);
        foreach (var label in domain.Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            var lb = Encoding.ASCII.GetBytes(label);
            ms.WriteByte((byte)lb.Length);
            ms.Write(lb, 0, lb.Length);
        }
        ms.WriteByte(0);
        ms.Write(new byte[] { 0, 1, 0, 1 }, 0, 4);
        if (isResponse)
        {
            var ans = new byte[16];
            WriteU16BE(ans, 0, 0xc00c); WriteU16BE(ans, 2, 1); WriteU16BE(ans, 4, 1);
            WriteU32BE(ans, 6, 300); WriteU16BE(ans, 10, 4);
            Buffer.BlockCopy(Ip4Bytes(ip), 0, ans, 12, 4);
            ms.Write(ans, 0, ans.Length);
        }
        return ms.ToArray();
    }

    private static string DecodeDnsName(byte[] buf, int start, int dnsStart)
    {
        var labels = new List<string>();
        int off = start;
        int guard = 0;
        while (off < buf.Length && guard++ < 64)
        {
            int len = buf[off];
            if (len == 0) break;
            if ((len & 0xc0) == 0xc0)
            {
                if (off + 1 >= buf.Length) break;
                off = dnsStart + (((len & 0x3f) << 8) | buf[off + 1]);
                continue;
            }
            if (off + 1 + len > buf.Length) break;
            labels.Add(Encoding.ASCII.GetString(buf, off + 1, len));
            off += 1 + len;
        }
        return string.Join(".", labels);
    }

    private static string ToPrintable(byte[] buf, int start, int count)
    {
        if (count <= 0) return "";
        var sb = new StringBuilder(count);
        for (int i = start; i < start + count && i < buf.Length; i++)
        {
            byte c = buf[i];
            sb.Append((c >= 32 && c <= 126) || c == '\r' || c == '\n' || c == '\t' ? (char)c : '.');
        }
        return sb.ToString();
    }

    public static PacketRecord DecodeEthernet(byte[] buf, string source, string ts = null)
    {
        ts ??= DateTime.UtcNow.ToString("o");
        var rec = new PacketRecord
        {
            ts = ts,
            source = source,
            length = buf.Length,
            hex = Convert.ToHexString(buf).ToLowerInvariant()
        };
        rec.layers.Add(new LayerInfo
        {
            name = $"Frame ({buf.Length} bytes on wire)",
            fields = new() { new[] { "Length", $"{buf.Length} bytes" }, new[] { "Source", source }, new[] { "Timestamp", ts } }
        });
        if (buf.Length < 14) { rec.info = "Truncated frame"; return rec; }

        var dstMac = BytesToMac(buf, 0);
        var srcMac = BytesToMac(buf, 6);
        var et = ReadU16BE(buf, 12);
        var etName = et == EthIpv4 ? "IPv4 (0x0800)" : et == EthArp ? "ARP (0x0806)" : $"0x{et:x4}";
        rec.layers.Add(new LayerInfo
        {
            name = $"Ethernet II, Src: {srcMac}, Dst: {dstMac}",
            fields = new() { new[] { "Destination", dstMac }, new[] { "Source", srcMac }, new[] { "Type", etName } }
        });

        int off = 14;
        if (et == EthArp && buf.Length >= off + 28)
        {
            rec.protocol = "ARP";
            var op = ReadU16BE(buf, off + 6);
            var sMac = BytesToMac(buf, off + 8);
            var sIp = BytesToIp4(buf, off + 14);
            var dIp = BytesToIp4(buf, off + 24);
            rec.src = sIp; rec.dst = dIp;
            rec.info = op == 1 ? $"Who has {dIp}? Tell {sIp}" : $"{sIp} is at {sMac}";
            rec.layers.Add(new LayerInfo
            {
                name = $"Address Resolution Protocol ({(op == 1 ? "request" : "reply")})",
                fields = new() { new[] { "Sender MAC", sMac }, new[] { "Sender IP", sIp }, new[] { "Target IP", dIp } }
            });
            return rec;
        }

        if (et == EthIpv4 && buf.Length >= off + 20)
        {
            int ihl = (buf[off] & 0x0f) * 4;
            int totalLen = ReadU16BE(buf, off + 2);
            byte ttl = buf[off + 8];
            byte proto = buf[off + 9];
            rec.src = BytesToIp4(buf, off + 12);
            rec.dst = BytesToIp4(buf, off + 16);
            rec.layers.Add(new LayerInfo
            {
                name = $"Internet Protocol Version 4, Src: {rec.src}, Dst: {rec.dst}",
                fields = new() { new[] { "Header Length", $"{ihl} bytes" }, new[] { "TTL", ttl.ToString() }, new[] { "Protocol", proto.ToString() } }
            });

            int l4 = off + ihl;
            int end = Math.Min(buf.Length, off + totalLen);
            if (proto == ProtoTcp && buf.Length >= l4 + 20)
            {
                rec.protocol = "TCP";
                rec.srcPort = ReadU16BE(buf, l4);
                rec.dstPort = ReadU16BE(buf, l4 + 2);
                uint seq = ReadU32BE(buf, l4 + 4);
                uint ack = ReadU32BE(buf, l4 + 8);
                int dataOff = ((buf[l4 + 12] >> 4) & 0x0f) * 4;
                byte fl = buf[l4 + 13];
                ushort win = ReadU16BE(buf, l4 + 14);
                if ((fl & 0x02) != 0) rec.flags.Add("SYN");
                if ((fl & 0x10) != 0) rec.flags.Add("ACK");
                if ((fl & 0x01) != 0) rec.flags.Add("FIN");
                if ((fl & 0x04) != 0) rec.flags.Add("RST");
                if ((fl & 0x08) != 0) rec.flags.Add("PSH");
                int payStart = l4 + dataOff;
                int payLen = Math.Max(0, end - payStart);
                rec.payloadText = ToPrintable(buf, payStart, payLen);
                rec.info = $"{rec.srcPort} → {rec.dstPort} [{string.Join(", ", rec.flags)}] Seq={seq} Ack={ack} Win={win} Len={payLen}";
                if (rec.flags.Contains("RST")) rec.alerts.Add("RST");
                if (new[] { 4444, 1337, 31337, 5555 }.Contains(rec.dstPort.Value)) rec.alerts.Add("SUS-PORT");

                rec.layers.Add(new LayerInfo
                {
                    name = $"Transmission Control Protocol, Src Port: {rec.srcPort}, Dst Port: {rec.dstPort}, Len: {payLen}",
                    fields = new() { new[] { "Sequence", seq.ToString() }, new[] { "Ack", ack.ToString() }, new[] { "Flags", string.Join(", ", rec.flags) }, new[] { "Window", win.ToString() } }
                });

                if (payLen > 0)
                {
                    if (rec.payloadText.StartsWith("GET ") || rec.payloadText.StartsWith("POST ") || rec.payloadText.StartsWith("HTTP/"))
                    {
                        rec.protocol = "HTTP";
                        rec.info = rec.payloadText.Split('\n')[0].Trim();
                    }
                    else if (rec.srcPort == 443 || rec.dstPort == 443 || (buf[payStart] == 0x17 && buf[payStart + 1] == 0x03))
                    {
                        rec.protocol = "TLS";
                        rec.info = $"TLSv1.3 Application Data ({rec.srcPort} → {rec.dstPort}, Len={payLen})";
                    }
                    else if (rec.srcPort == 22 || rec.dstPort == 22 || rec.payloadText.StartsWith("SSH-"))
                    {
                        rec.protocol = "SSH";
                        rec.info = rec.payloadText.StartsWith("SSH-") ? rec.payloadText.Trim() : $"SSHv2 Packet ({rec.srcPort} → {rec.dstPort})";
                    }
                }
            }
            else if (proto == ProtoUdp && buf.Length >= l4 + 8)
            {
                rec.protocol = "UDP";
                rec.srcPort = ReadU16BE(buf, l4);
                rec.dstPort = ReadU16BE(buf, l4 + 2);
                int payStart = l4 + 8;
                int payLen = Math.Max(0, end - payStart);
                rec.payloadText = ToPrintable(buf, payStart, payLen);
                rec.info = $"{rec.srcPort} → {rec.dstPort} Len={payLen}";
                rec.layers.Add(new LayerInfo
                {
                    name = $"User Datagram Protocol, Src Port: {rec.srcPort}, Dst Port: {rec.dstPort}",
                    fields = new() { new[] { "Source Port", rec.srcPort.ToString() }, new[] { "Destination Port", rec.dstPort.ToString() }, new[] { "Length", payLen.ToString() } }
                });
                if ((rec.srcPort == 53 || rec.dstPort == 53) && payLen >= 12)
                {
                    rec.protocol = "DNS";
                    ushort txId = ReadU16BE(buf, payStart);
                    bool isResp = (ReadU16BE(buf, payStart + 2) & 0x8000) != 0;
                    string qName = DecodeDnsName(buf, payStart + 12, payStart);
                    rec.info = $"Standard query{(isResp ? " response" : "")} 0x{txId:x4} A {qName}";
                }
            }
            else if (proto == ProtoIcmp && buf.Length >= l4 + 8)
            {
                rec.protocol = "ICMP";
                byte t = buf[l4];
                ushort id = ReadU16BE(buf, l4 + 4);
                ushort seq = ReadU16BE(buf, l4 + 6);
                rec.info = $"{(t == 8 ? "Echo (ping) request" : "Echo (ping) reply")} id=0x{id:x4}, seq={seq}";
            }
        }
        return rec;
    }

    public static List<PacketRecord> ParsePcap(byte[] buf)
    {
        if (buf.Length < 24) throw new InvalidDataException("PCAP too small");
        uint magic = BitConverter.ToUInt32(buf, 0);
        bool le = magic == 0xa1b2c3d4 || magic == 0xa1b23c4d;
        bool be = magic == 0xd4c3b2a1 || magic == 0x4d3cb2a1;
        if (!le && !be) throw new InvalidDataException($"Unsupported PCAP magic 0x{magic:x8}");

        uint RU32(int o) => le ? BitConverter.ToUInt32(buf, o) : ReadU32BE(buf, o);
        var list = new List<PacketRecord>();
        int off = 24, idx = 1;
        double t0 = 0;
        while (off + 16 <= buf.Length && list.Count < 5000)
        {
            uint sec = RU32(off);
            uint frac = RU32(off + 4);
            int incl = (int)RU32(off + 8);
            off += 16;
            if (incl < 0 || off + incl > buf.Length) break;
            var raw = new byte[incl];
            Buffer.BlockCopy(buf, off, raw, 0, incl);
            off += incl;
            double epoch = sec + frac / 1_000_000.0;
            if (idx == 1) t0 = epoch;
            var rec = DecodeEthernet(raw, "pcap-file", DateTimeOffset.FromUnixTimeMilliseconds((long)(epoch * 1000)).UtcDateTime.ToString("o"));
            rec.id = idx++;
            rec.relTime = Math.Max(0, Math.Round(epoch - t0, 4));
            list.Add(rec);
        }
        return list;
    }

    public static byte[] BuildPcap(IEnumerable<PacketRecord> packets)
    {
        using var ms = new MemoryStream();
        using var bw = new BinaryWriter(ms);
        bw.Write(0xa1b2c3d4u); bw.Write((ushort)2); bw.Write((ushort)4);
        bw.Write(0); bw.Write(0u); bw.Write(65535u); bw.Write(1u);
        foreach (var p in packets)
        {
            if (string.IsNullOrEmpty(p.hex)) continue;
            var raw = Convert.FromHexString(p.hex);
            var dto = DateTimeOffset.TryParse(p.ts, out var d) ? d : DateTimeOffset.UtcNow;
            bw.Write((uint)dto.ToUnixTimeSeconds());
            bw.Write((uint)((dto.ToUnixTimeMilliseconds() % 1000) * 1000));
            bw.Write((uint)raw.Length);
            bw.Write((uint)raw.Length);
            bw.Write(raw);
        }
        return ms.ToArray();
    }
}
