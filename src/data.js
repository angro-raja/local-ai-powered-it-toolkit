'use strict';

window.ITKIT_DATA = {
  AI_TOOLS: [
    {
      id: 'ai-logs', title: 'Log & Error Analysis', pill: 'LOGS', btn: 'Analyze Logs', model: 'qwen3.5:9b',
      desc: 'Pinpoint root cause, severity, IOCs, and exact remediation commands.',
      sample: "Dec 25 14:14:02 srv01 sshd[2419]: Failed password for root from 198.51.100.4 port 51922 ssh2\nDec 25 14:14:06 srv01 nginx[2450]: bind() to 0.0.0.0:443 failed (98: Address already in use)\nDec 25 14:14:11 srv01 kernel: [81240.21] Out of memory: Killed process 3912 (node) total-vm:8123400kB",
      prompt: 'You are a senior SRE / sysadmin. Analyze these logs in clear structured Markdown: 1) Severity & Summary, 2) Root Cause per error, 3) Exact remediation commands, 4) Prevention.'
    },
    {
      id: 'ai-net', title: 'Socket & ARP Audit', pill: 'NETSEC', btn: 'Audit Traffic', model: 'qwen3.5:9b',
      desc: 'Spot suspicious sockets, unusual ports, PIDs, and ARP anomalies.',
      sample: "TCP 10.0.10.20:51234 -> 203.0.113.42:4444 SYN_SENT PID=4912\nTCP 0.0.0.0:3389 -> 0.0.0.0:0 LISTENING PID=1120\nARP 10.0.10.1 -> aa:bb:cc:dd:ee:01 dynamic\nARP 10.0.10.20 -> ff:ff:ff:ff:ff:ff static",
      prompt: 'You are a network security engineer. Audit these sockets/ARP entries in Markdown: highlight risks, suspicious ports/PIDs, and give safe verification commands.'
    },
    {
      id: 'ai-cfg', title: 'Config & Security Audit', pill: 'CONFIG', btn: 'Audit Config', model: 'qwen3.5:9b',
      desc: 'Review SSHD, Nginx, UFW, Docker Compose, or firewall configs.',
      sample: "Port 22\nPermitRootLogin yes\nPasswordAuthentication yes\nX11Forwarding yes\nMaxAuthTries 10\nAllowTcpForwarding yes",
      prompt: 'Audit this config for security misconfigurations in Markdown. Provide exact hardened replacement config and explain each change briefly.'
    },
    {
      id: 'ai-script', title: 'Script Generator', pill: 'CODEGEN', btn: 'Generate Script', model: 'qwen2.5-coder:7b',
      desc: 'Generate clean PowerShell or Bash automation scripts with safety checks.',
      sample: "Write a PowerShell script that checks free disk space on all fixed drives, warns under 15%, and exports a CSV summary to $env:TEMP.",
      prompt: 'You are an automation engineer. Write a clean, safe, production-ready script (PowerShell or Bash) with error handling and a brief usage note in Markdown.'
    },
    {
      id: 'ai-fw', title: 'Firewall Rules Builder', pill: 'FIREWALL', btn: 'Build Rules', model: 'qwen2.5-coder:7b',
      desc: 'Generate UFW, nftables, and Windows Firewall rules accurately.',
      sample: "Allow SSH (22) only from 10.0.10.0/24 and HTTPS (443) from anywhere; deny all other inbound traffic.",
      prompt: 'Generate accurate, safe firewall rules in Markdown for both Linux (UFW + nftables) and Windows (New-NetFirewallRule PowerShell), including rollback notes.'
    },
    {
      id: 'ai-explain', title: 'CLI Explainer', pill: 'EXPLAIN', btn: 'Explain', model: 'qwen3.5:9b',
      desc: 'Break down complex flags, risk level, and safer dry-run alternatives.',
      sample: "find /var/log -type f -name '*.log' -mtime +14 -delete",
      prompt: 'Explain this CLI command in Markdown: 1) Plain-English summary, 2) Every flag explained, 3) Risk level, 4) Safer dry-run alternative.'
    }
  ],

  PLAYBOOKS: [
    ['WIN: Disk & Volume Health', 'Get-Volume | Where-Object DriveLetter | Select-Object DriveLetter,FileSystemLabel,HealthStatus,@{N="FreeGB";E={[math]::Round($_.SizeRemaining/1GB,2)}} | Format-Table -AutoSize'],
    ['WIN: Top CPU Processes', 'Get-Process | Sort-Object CPU -Descending | Select-Object -First 15 Name,Id,CPU,@{N="RAM_MB";E={[math]::Round($_.WorkingSet64/1MB,1)}} | Format-Table -AutoSize'],
    ['WIN: SMB Active Sessions', 'Get-SmbSession | Format-Table -AutoSize'],
    ['WIN: Critical/Error Events (24h)', 'Get-WinEvent -FilterHashtable @{LogName="System","Application";Level=1,2;StartTime=(Get-Date).AddHours(-24)} -MaxEvents 40 | Format-Table -Wrap -AutoSize'],
    ['WIN: Listening Ports + Process', 'Get-NetTCPConnection -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess,@{N="Process";E={(Get-Process -Id $_.OwningProcess -EA SilentlyContinue).Name}} | Sort-Object LocalPort | Format-Table -AutoSize'],
    ['LIN: Failed Units & Load', 'uptime; systemctl --failed --no-pager; free -h; df -hT'],
    ['LIN: Listening Sockets', 'ss -tulpn 2>/dev/null || netstat -tulpn 2>/dev/null'],
    ['LIN: Docker Status & Logs', 'docker ps -a --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"; docker stats --no-stream']
  ],

  PORTS: [
    [20, 'TCP', 'FTP-Data', 'File Transfer Protocol (data)'],
    [21, 'TCP', 'FTP', 'File Transfer Protocol (control)'],
    [22, 'TCP', 'SSH', 'Secure Shell / SFTP / SCP'],
    [23, 'TCP', 'Telnet', 'Unencrypted remote terminal (avoid)'],
    [25, 'TCP', 'SMTP', 'Mail transfer'],
    [53, 'TCP/UDP', 'DNS', 'Domain Name System'],
    [67, 'UDP', 'DHCP', 'Dynamic IP assignment (server)'],
    [80, 'TCP', 'HTTP', 'Unencrypted web traffic'],
    [110, 'TCP', 'POP3', 'Mail retrieval'],
    [123, 'UDP', 'NTP', 'Network Time Protocol'],
    [143, 'TCP', 'IMAP', 'Mail access'],
    [161, 'UDP', 'SNMP', 'Network monitoring'],
    [389, 'TCP/UDP', 'LDAP', 'Directory services'],
    [443, 'TCP/UDP', 'HTTPS / QUIC', 'TLS encrypted web / HTTP3'],
    [445, 'TCP', 'SMB2/3', 'Windows file & printer sharing'],
    [587, 'TCP', 'SMTP-SUB', 'Authenticated mail submission'],
    [636, 'TCP', 'LDAPS', 'LDAP over TLS'],
    [1433, 'TCP', 'MSSQL', 'Microsoft SQL Server'],
    [3306, 'TCP', 'MySQL', 'MySQL / MariaDB'],
    [3389, 'TCP/UDP', 'RDP', 'Windows Remote Desktop'],
    [5432, 'TCP', 'PostgreSQL', 'PostgreSQL database'],
    [6379, 'TCP', 'Redis', 'In-memory data store'],
    [8006, 'TCP', 'Proxmox', 'Proxmox VE web console'],
    [8080, 'TCP', 'HTTP-Alt', 'Alternate HTTP / proxy'],
    [8765, 'TCP', 'ITKit', 'ITKit v3.0 local web UI'],
    [11434, 'TCP', 'Ollama', 'Local LLM inference API'],
    [51820, 'UDP', 'WireGuard', 'Modern VPN tunnel']
  ],

  // [command, description, category, shell]
  WIN_CMDS: [
    // Networking
    ['ipconfig /all', 'Full network adapter, IP, DNS, MAC & DHCP details', 'Network', 'CMD'],
    ['ipconfig /flushdns', 'Clear local DNS resolver cache', 'Network', 'CMD'],
    ['ipconfig /release && ipconfig /renew', 'Release and renew DHCP lease', 'Network', 'CMD'],
    ['netsh winsock reset && netsh int ip reset', 'Reset Winsock catalog & TCP/IP stack (reboot)', 'Network', 'CMD'],
    ['netsh wlan show profiles', 'List saved Wi-Fi networks', 'Network', 'CMD'],
    ['netsh wlan show profile name="SSID" key=clear', 'Show saved Wi-Fi password for profile', 'Network', 'CMD'],
    ['tracert -d 1.1.1.1', 'Trace route hops without slow reverse DNS', 'Network', 'CMD'],
    ['pathping 1.1.1.1', 'Combine traceroute & per-hop packet loss stats', 'Network', 'CMD'],
    ['nslookup -type=MX example.com 1.1.1.1', 'Query MX DNS records via Cloudflare DNS', 'Network', 'CMD'],
    ['Resolve-DnsName example.com -Type ANY -Server 1.1.1.1', 'Full PowerShell DNS record lookup', 'Network', 'PS'],
    ['Test-NetConnection host -Port 443 -InformationLevel Detailed', 'TCP port test, ping & route check', 'Network', 'PS'],
    ['netstat -abno', 'All sockets, owning PIDs & executable names (admin)', 'Network', 'CMD'],
    ['Get-NetTCPConnection -State Listen | Sort-Object LocalPort', 'List listening TCP ports cleanly', 'Network', 'PS'],
    ['Get-NetIPConfiguration', 'Clean overview of IPs, gateways & DNS servers', 'Network', 'PS'],
    ['arp -a', 'View local IP-to-MAC ARP cache', 'Network', 'CMD'],
    ['Get-NetAdapter | Select-Object Name,Status,LinkSpeed,MacAddress', 'Show NIC link status, speed & MAC', 'Network', 'PS'],
    ['route print -4', 'Display IPv4 routing table', 'Network', 'CMD'],
    ['pktmon start --etw -m real-time', 'Built-in Windows live packet capture (admin)', 'Network', 'CMD'],
    // System & Repair
    ['sfc /scannow', 'Scan and repair corrupted Windows system files', 'System', 'CMD'],
    ['DISM /Online /Cleanup-Image /CheckHealth', 'Quick check of Windows component store health', 'System', 'CMD'],
    ['DISM /Online /Cleanup-Image /RestoreHealth', 'Repair Windows image via Windows Update', 'System', 'CMD'],
    ['chkdsk C: /scan', 'Online NTFS filesystem error scan (no reboot)', 'System', 'CMD'],
    ['systeminfo', 'OS build, uptime, RAM, hotfixes & domain info', 'System', 'CMD'],
    ['Get-ComputerInfo | Select-Object CsName,OsName,OsBuildNumber,OsUptime', 'Compact PowerShell host & uptime summary', 'System', 'PS'],
    ['shutdown /r /t 0', 'Immediate system reboot', 'System', 'CMD'],
    ['shutdown /r /fw /t 0', 'Reboot directly into UEFI / BIOS firmware', 'System', 'CMD'],
    ['powercfg /batteryreport', 'Generate HTML laptop battery health report', 'System', 'CMD'],
    ['powercfg /lastwake', 'Identify what device woke the PC from sleep', 'System', 'CMD'],
    ['msinfo32', 'Open graphical System Information window', 'System', 'CMD'],
    ['wevtutil qe System /c:20 /f:text /rd:true', 'Last 20 System event log entries in CMD', 'System', 'CMD'],
    // Storage & Files
    ['Get-Volume | Select-Object DriveLetter,FileSystemLabel,HealthStatus,@{N="FreeGB";E={[math]::Round($_.SizeRemaining/1GB,2)}}', 'Check drive health and free space in GB', 'Storage', 'PS'],
    ['Get-PhysicalDisk | Select-Object FriendlyName,MediaType,HealthStatus,OperationalStatus,Size', 'Inspect SSD/HDD SMART health & media type', 'Storage', 'PS'],
    ['robocopy C:\\src D:\\dst /MIR /Z /R:3 /W:2 /MT:8', 'Fast multithreaded mirror copy with retries', 'Storage', 'CMD'],
    ['cipher /w:C:\\temp', 'Overwrite deleted space securely on folder drive', 'Storage', 'CMD'],
    ['vssadmin list shadows', 'List Volume Shadow Copy restore points', 'Storage', 'CMD'],
    ['Get-ChildItem C:\\ -File -Recurse -EA SilentlyContinue | Sort-Object Length -Desc | Select-Object -First 15 FullName,@{N="MB";E={[math]::Round($_.Length/1MB,1)}}', 'Find top 15 largest files on C:', 'Storage', 'PS'],
    // Processes & Services
    ['tasklist /svc', 'List processes and hosted Windows services', 'Processes', 'CMD'],
    ['taskkill /F /PID 1234', 'Force terminate process by PID', 'Processes', 'CMD'],
    ['taskkill /F /IM app.exe /T', 'Force kill process tree by image name', 'Processes', 'CMD'],
    ['Get-Process | Sort-Object WorkingSet64 -Desc | Select-Object -First 15 Name,Id,CPU,@{N="RAM_MB";E={[math]::Round($_.WorkingSet64/1MB,1)}}', 'Top 15 memory-hungry processes', 'Processes', 'PS'],
    ['Get-Service | Where-Object { $_.Status -eq "Running" }', 'List all currently running services', 'Processes', 'PS'],
    ['Restart-Service Spooler -Force', 'Force restart Print Spooler service', 'Processes', 'PS'],
    ['sc queryex servicename', 'Inspect service state & PID in CMD', 'Processes', 'CMD'],
    ['Get-CimInstance Win32_StartupCommand | Select-Object Name,Command,Location', 'Audit all startup programs', 'Processes', 'PS'],
    // Users, AD & Security
    ['whoami /all', 'Current user, SID, domain groups & privileges', 'Security', 'CMD'],
    ['net user', 'List local user accounts', 'Security', 'CMD'],
    ['net localgroup administrators', 'Check members of local Administrators group', 'Security', 'CMD'],
    ['gpresult /r', 'Summary of applied Group Policy Objects (GPO)', 'Security', 'CMD'],
    ['gpupdate /force', 'Force immediate Group Policy refresh', 'Security', 'CMD'],
    ['nltest /dsgetdc:domain.local', 'Find active Domain Controller & site', 'Security', 'CMD'],
    ['Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,IsTamperProtected', 'Check Windows Defender & Tamper Protection', 'Security', 'PS'],
    ['Get-WinEvent -FilterHashtable @{LogName="Security";Id=4625} -MaxEvents 20', 'Check last 20 failed logon events (4625)', 'Security', 'PS'],
    ['Get-WinEvent -FilterHashtable @{LogName="System","Application";Level=1,2} -MaxEvents 25', 'Last 25 Critical/Error events across logs', 'Security', 'PS'],
    ['certutil -verify mycert.cer', 'Verify X.509 certificate chain & revocation', 'Security', 'CMD'],
    // Firewall & Packages
    ['netsh advfirewall show allprofiles', 'Show Windows Firewall state for all profiles', 'Firewall', 'CMD'],
    ['Get-NetFirewallRule -Enabled True -Direction Inbound | Select-Object -First 25 DisplayName,Action,Profile', 'List active inbound firewall rules', 'Firewall', 'PS'],
    ['New-NetFirewallRule -DisplayName "Allow App 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow', 'Create inbound TCP allow rule', 'Firewall', 'PS'],
    ['winget upgrade --all --include-unknown', 'Update all installed software via winget', 'Packages', 'CMD'],
    ['winget list', 'List installed packages managed by winget', 'Packages', 'CMD'],
    ['Get-HotFix | Sort-Object InstalledOn -Desc | Select-Object -First 15', 'Show 15 most recent Windows Updates', 'Packages', 'PS']
  ],

  // [command, description, category]
  LIN_CMDS: [
    // Networking & Capture
    ['ip -br -c a', 'Compact colored interfaces & IP addresses', 'Network'],
    ['ip -br r', 'Clean IPv4/IPv6 routing table', 'Network'],
    ['ip neigh show', 'View ARP / neighbor cache table', 'Network'],
    ['ss -tulpn', 'Listening TCP/UDP sockets with process PIDs', 'Network'],
    ['ss -s', 'Socket summary statistics (TCP/UDP/estab)', 'Network'],
    ['tcpdump -ni any port 443 -c 50', 'Capture 50 live HTTPS packets', 'Network'],
    ['tcpdump -ni eth0 -w /tmp/cap.pcap "not port 22"', 'Write live capture to .pcap (excluding SSH)', 'Network'],
    ['tshark -i eth0 -Y "http.request || dns"', 'Live filtered HTTP/DNS packet stream', 'Network'],
    ['dig +short example.com A', 'Quick DNS A-record lookup', 'Network'],
    ['dig @1.1.1.1 example.com ANY +noall +answer', 'Full DNS lookup via Cloudflare', 'Network'],
    ['mtr -rwzbc 10 1.1.1.1', 'Live combined traceroute + packet loss report', 'Network'],
    ['curl -sI -w "HTTP:%{http_code} TTFB:%{time_starttransfer}s\\n" https://example.com', 'Inspect HTTP headers & TTFB latency', 'Network'],
    ['openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null | openssl x509 -noout -dates -issuer', 'Check remote SSL/TLS certificate expiry', 'Network'],
    ['nc -zv host 22 80 443', 'Fast TCP port reachability test', 'Network'],
    ['nmcli dev status', 'NetworkManager interface state overview', 'Network'],
    // Systemd & Logs
    ['systemctl --failed --no-pager', 'List all failed systemd units', 'Systemd'],
    ['systemctl status nginx --no-pager -l', 'Full service status & recent logs', 'Systemd'],
    ['systemctl restart nginx && systemctl is-active nginx', 'Restart service and verify active', 'Systemd'],
    ['journalctl -p 3 -xb --no-pager', 'Boot errors (priority err & above)', 'Systemd'],
    ['journalctl -u ssh -n 60 --no-pager', 'Last 60 SSH daemon log entries', 'Systemd'],
    ['journalctl -f -u docker', 'Follow live logs for a service', 'Systemd'],
    ['journalctl --disk-usage', 'Check how much disk space journald uses', 'Systemd'],
    ['journalctl --vacuum-time=7d', 'Shrink systemd logs older than 7 days', 'Systemd'],
    ['dmesg -T --level=err,warn | tail -n 30', 'Recent kernel warnings & errors with timestamps', 'Systemd'],
    ['systemd-analyze blame | head -n 15', 'Find slowest services during boot', 'Systemd'],
    // Disks, LVM & ZFS
    ['df -hT -x tmpfs -x devtmpfs', 'Human-readable disk usage with FS types', 'Storage'],
    ['du -h --max-depth=1 /var 2>/dev/null | sort -hr', 'Find largest subdirectories inside /var', 'Storage'],
    ['lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT,MODEL', 'Full block device tree & mountpoints', 'Storage'],
    ['iostat -xz 1 5', 'Real-time disk I/O utilization & latency', 'Storage'],
    ['find / -xdev -type f -size +500M -exec ls -lh {} + 2>/dev/null', 'Locate files larger than 500MB on root FS', 'Storage'],
    ['smartctl -a /dev/nvme0n1', 'Inspect NVMe/SSD SMART health & wear', 'Storage'],
    ['zpool status -v', 'Check ZFS pool health & checksum errors', 'Storage'],
    ['zfs list -o name,used,avail,refer,mountpoint', 'List ZFS datasets and space usage', 'Storage'],
    ['mount | column -t', 'Display all active mounts cleanly aligned', 'Storage'],
    ['lsof +L1', 'Find deleted files still held open by PIDs', 'Storage'],
    // Processes & Performance
    ['ps aux --sort=-%mem | head -n 15', 'Top 15 memory-consuming processes', 'Processes'],
    ['ps aux --sort=-%cpu | head -n 15', 'Top 15 CPU-consuming processes', 'Processes'],
    ['free -h', 'RAM & swap usage summary', 'Processes'],
    ['uptime -p && nproc', 'Readable uptime & CPU core count', 'Processes'],
    ['vmstat 1 5', 'Live CPU, memory, swap & I/O snapshot', 'Processes'],
    ['lsof -i :443', 'Show which process is holding port 443', 'Processes'],
    ['fuser -v 80/tcp', 'Identify PID bound to TCP port 80', 'Processes'],
    ['kill -9 $(pgrep -f myscript)', 'Force kill matching processes cleanly', 'Processes'],
    ['crontab -l', 'List current user scheduled cron jobs', 'Processes'],
    // Security, Users & SSH
    ['last -n 15', 'Recent successful user logins', 'Security'],
    ['lastb -n 15 2>/dev/null || journalctl -u ssh | grep Failed | tail -n 15', 'Inspect recent failed login attempts', 'Security'],
    ['id && groups', 'Current UID/GID and group memberships', 'Security'],
    ['sudo grep -E "PermitRootLogin|PasswordAuthentication|Port" /etc/ssh/sshd_config', 'Audit critical SSHD settings', 'Security'],
    ['ssh-keygen -t ed25519 -C "ops@host"', 'Generate modern Ed25519 SSH keypair', 'Security'],
    ['ssh -L 8080:127.0.0.1:80 user@host', 'Local SSH port forward tunnel', 'Security'],
    ['ufw status numbered', 'Inspect UFW firewall rules with index numbers', 'Security'],
    ['ufw allow from 10.0.10.0/24 to any port 22 proto tcp', 'Restrict SSH to internal subnet only', 'Security'],
    ['nft list ruleset', 'Dump complete nftables firewall ruleset', 'Security'],
    ['fail2ban-client status sshd', 'Check banned IPs in fail2ban SSH jail', 'Security'],
    ['find / -perm -4000 -type f 2>/dev/null', 'Audit all SUID binaries on system', 'Security'],
    // Docker & Containers
    ['docker ps -a --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"', 'Clean container status & ports table', 'Docker'],
    ['docker stats --no-stream', 'One-shot CPU/RAM/Net usage per container', 'Docker'],
    ['docker logs --tail 100 -f container_name', 'Follow last 100 lines of container logs', 'Docker'],
    ['docker exec -it container_name sh', 'Open interactive shell inside container', 'Docker'],
    ['docker system df', 'Inspect Docker image, volume & cache usage', 'Docker'],
    ['docker system prune -af --volumes', 'Remove unused images, networks & volumes', 'Docker'],
    // Files, Archives & Text
    ['tar -czvf backup.tar.gz /path/to/dir', 'Create compressed .tar.gz archive', 'Files'],
    ['tar -xzvf backup.tar.gz -C /target/dir', 'Extract .tar.gz archive to destination', 'Files'],
    ['rsync -avhP --delete /src/ /dst/', 'Incremental sync with progress & perms', 'Files'],
    ['grep -rnw /etc/nginx -e "proxy_pass"', 'Recursive exact-word config search', 'Files'],
    ['awk \'{print $1}\' /var/log/nginx/access.log | sort | uniq -c | sort -nr | head -n 10', 'Top 10 client IPs from Nginx access log', 'Files'],
    ['sha256sum file.iso', 'Verify SHA-256 checksum of file', 'Files']
  ]
};
