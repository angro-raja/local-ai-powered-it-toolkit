# Local AI-Powered IT Toolkit (ITKit v2.3)

Kohalik IT-toorriistakomplekt, mis jookseb pordil 8765 ning kasutab lokaalset LLM-i (qwen3.5:9b, keep_alive: 15m).

## Staatus (v2.3.0)
- Disabled failed features: Network Packet Analyser / packet tracer ja sellega seotud capture/SSE funktsioonid on keelatud (/api/capture/* tagastab 410).
- Ulejannud UI ja tooriistad on taastatud.

## Kaivitamine
    cd "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
    node serve.js

Brauseris: http://127.0.0.1:8765/
