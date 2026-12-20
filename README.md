# Local AI-Powered IT Toolkit (ITKit v2.3)

Kohalik ja privaatsust hoidev IT-tööriistakomplekt, mis jookseb lokaalselt pordil 8765 ning kasutab vajadusel lokaalset LLM-i (qwen3.5:9b, keep_alive: 15m).

## Staatus (v2.3.0)
- **Disabled failed features:** Network Packet Analyser / packet tracer ja sellega seotud SSE/capture süstid on stabiilsuse huvides eemaldatud/keelatud (/api/capture/* tagastab 410).
- Ülejäänud UI, navigeerimine ja lokaalsed tööriistad on taastatud.

## Kiirkäivitus
    cd "C:\Users\user\Desktop\Dokumendid\GitHub Projektid\local-ai-powered-it-toolkit"
    node serve.js

Ava brauseris [http://127.0.0.1:8765/](http://127.0.0.1:8765/)
