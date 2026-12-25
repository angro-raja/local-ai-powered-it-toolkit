'use strict';

window.ITKIT_DATA = {
  AI_TOOLS: [
    {
      id: 'ai-logs', title: 'Log & Error Analysis', pill: 'LOGS', btn: 'Analyze Logs',
      desc: 'Pinpoint root cause, severity, IOCs, and exact remediation commands.',
      sample: "Dec 25 14:14:02 srv01 sshd[2419]: Failed password for root from 198.51.100.4 port 51922 ssh2\nDec 25 14:14:06 srv01 nginx[2450]: bind() to 0.0.0.0:443 failed (98: Address already in use)\nDec 25 14:14:11 srv01 kernel: [81240.21] Out of memory: Killed process 3912 (node) total-vm:8123400kB",
      prompt: 'You are a senior SRE / sysadmin. Analyze these logs in clear structured Markdown: 1) Severity & Summary, 2) Root Cause per error, 3) Exact remediation commands, 4) Prevention.'
    },
    {
      id: 'ai-net', title: 'Socket & ARP Security Audit', pill: 'NETSEC', btn: 'Audit Traffic',
      desc: 'Spot suspicious sockets, unusual ports, PIDs, and ARP anomalies.',
      sample: "TCP 10.0.10.20:51234 -> 203.0.113.42:4444 SYN_SENT PID=4912\nTCP 0.0.0.0:3389 -> 0.0.0.0:0 LISTENING PID=1120\nARP 10.0.10.1 -> aa:bb:cc:dd:ee:01 dynamic\nARP 10.0.10.20 -> ff:ff:ff:ff:ff:ff static",
      prompt: 'You are a network security engineer. Audit these sockets/ARP entries in Markdown: highlight risks, suspicious ports/PIDs, and give safe verification commands.'
    },
    {
      id: 'ai-health', title: 'Monitoring Report', pill: 'HEALTH', btn: 'Generate Report',
      desc: 'Summarize CPU, RAM, disk, ZFS, and service bottlenecks.',
      sample: "/dev/sda1 50G 49G 512M 99% /\nMem: 16Gi total, 14.8Gi used, 310Mi free\nzpool status tank: DEGRADED (nvme1n1 checksum: 14)\nsystemctl --failed: certbot.service failed",
      prompt: 'Write a concise server health report in Markdown: overall risk level, bottlenecks, immediate fixes, and follow-up monitoring recommendations.'
    },
    {
      id: 'ai-cfg', title: 'Config & Security Audit', pill: 'CONFIG', btn: 'Audit Config',
      desc: 'Review SSHD, Nginx, UFW, Docker Compose, or firewall configs.',
      sample: "Port 22\nPermitRootLogin yes\nPasswordAuthentication yes\nX11Forwarding yes\nMaxAuthTries 10\nAllowTcpForwarding yes",
      prompt: 'Audit this config for security misconfigurations in Markdown. Provide exact hardened replacement config and explain each change briefly.'
    },
    {
      id: 'ai-script', title: 'Script Generator', pill: 'CODEGEN', btn: 'Generate Script',
      desc: 'Generate clean PowerShell or Bash automation scripts with safety checks.',
      sample: "Write a PowerShell script that checks free disk space on all fixed drives, warns under 15%, and exports a CSV summary to $env:TEMP.",
      prompt: 'You are an automation engineer. Write a clean, safe, production-ready script (PowerShell or Bash) with error handling and a brief usage note in Markdown.'
    },
    {
      id: 'ai-fw', title: 'Firewall Rules Builder', pill: 'FIREWALL', btn: 'Build Rules',
      desc: 'Generate UFW, nftables, and Windows Firewall rules accurately.',
      sample: "Allow SSH (22) only from 10.0.10.0/24 and HTTPS (443) from anywhere; deny all other inbound traffic.",
      prompt: 'Generate accurate, safe firewall rules in Markdown for both Linux (UFW + nftables) and Windows (New-NetFirewallRule PowerShell), including rollback notes.'
    },
    {
      id: 'ai-postmortem', title: 'Incident Post-Mortem', pill: 'REPORT', btn: 'Draft Report',
      desc: 'Turn rough incident notes and logs into an executive post-mortem.',
      sample: "19:12 nginx failed after TLS cert renewal. 19:14 port 443 held by caddy. 19:18 caddy stopped, nginx reloaded, service healthy.",
      prompt: 'Write a concise, blameless incident post-mortem in Markdown with: Executive Summary, Impact, Timeline, Root Cause, Resolution, and Action Items.'
    },
    {
      id: 'ai-explain', title: 'CLI Command Explainer', pill: 'EXPLAIN', btn: 'Explain',
      desc: 'Break down complex flags, risk level, and safer dry-run alternatives.',
      sample: "find /var/log -type f -name '*.log' -mtime +14 -delete",
      prompt: 'Explain this CLI command in Markdown: 1) Plain-English summary, 2) Every flag explained, 3) Risk level, 4) Safer dry-run alternative.'
    }
  ],

  KILLER_SCRIPTS: [
    { name: 'URT.ps1 — Universal Rename Tool', tag: 'AD / Hostname', desc: 'Rename local or domain-joined Windows hosts while preserving AD trust.', cmd: 'irm https://raw.githubusercontent.com/SteveTheKiller/killer-scripts/main/URT.ps1 | iex', url: 'https://github.com/SteveTheKiller/killer-scripts/blob/main/URT.ps1' },
    { name: 'DEPOT — Deployment & Repair', tag: 'Maintenance', desc: 'Elevated maintenance and repair workflow with UAC self-elevation.', cmd: 'Set-ExecutionPolicy -Scope Process Bypass -Force', url: 'https://github.com/SteveTheKiller/killer-scripts' },
    { name: 'Cache & Temp Cleanup', tag: 'Cleanup', desc: 'Clean crash dumps, WER files, and stale temp/cache artifacts.', cmd: 'Get-ChildItem $env:TEMP -Recurse -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue', url: 'https://github.com/SteveTheKiller/killer-scripts' },
    { name: 'OEM & Bloatware Audit', tag: 'Debloat', desc: 'List installed Appx packages before selectively removing bloatware.', cmd: 'Get-AppxPackage | Select-Object Name, PackageFullName | Sort-Object Name', url: 'https://github.com/SteveTheKiller/killer-scripts' },
    { name: 'Defender & Endpoint Audit', tag: 'Security', desc: 'Verify AM service, real-time protection, and Tamper Protection.', cmd: 'Get-MpComputerStatus | Select-Object AMServiceEnabled, AntivirusEnabled, IoavProtectionEnabled, IsTamperProtected', url: 'https://github.com/SteveTheKiller/killer-scripts' },
    { name: 'Stale Profile Audit', tag: 'Profiles', desc: 'Inspect non-special local user profiles and last use timestamps.', cmd: 'Get-CimInstance Win32_UserProfile | Where-Object { -not $_.Special } | Select-Object LocalPath, LastUseTime', url: 'https://github.com/SteveTheKiller/killer-scripts' }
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

  WIN_CMDS: [
    ['ipconfig /all', 'Full network adapter, DNS & DHCP info'],
    ['ipconfig /flushdns', 'Clear local DNS resolver cache'],
    ['Test-NetConnection host -Port 443', 'TCP connectivity & traceroute check'],
    ['netstat -ano', 'All active TCP/UDP sockets with PIDs'],
    ['Get-NetTCPConnection -State Listen', 'List listening ports in PowerShell'],
    ['arp -a', 'View local IP-to-MAC neighbor cache'],
    ['pktmon start --etw -m real-time', 'Built-in Windows packet monitor (admin)'],
    ['sfc /scannow', 'Scan and repair protected system files'],
    ['DISM /Online /Cleanup-Image /RestoreHealth', 'Repair Windows component store'],
    ['Get-WinEvent -LogName System -MaxEvents 25', 'Latest 25 System event log entries'],
    ['tasklist /svc', 'List processes and hosted services'],
    ['gpresult /r', 'Show applied Group Policy settings']
  ],

  LIN_CMDS: [
    ['ip -br a', 'Compact interfaces & IP addresses'],
    ['ip neigh show', 'View ARP / neighbor table'],
    ['ss -tulpn', 'Listening TCP/UDP sockets with PIDs'],
    ['tcpdump -ni any port 443', 'Capture live HTTPS packets'],
    ['tshark -i eth0 -f "tcp port 53"', 'Live CLI packet capture filter'],
    ['journalctl -u ssh -n 50 --no-pager', 'Recent SSH daemon logs'],
    ['systemctl --failed', 'List failed systemd services'],
    ['ufw status verbose', 'Inspect UFW firewall rules'],
    ['zpool status', 'Check ZFS pool health & errors'],
    ['df -hT', 'Mounted filesystems & usage'],
    ['dig +short example.com A', 'Quick DNS A-record query'],
    ['curl -Iv https://example.com', 'Inspect HTTP/TLS response headers']
  ]
};
