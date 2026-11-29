# Luzes

Local web app to control three Wi-Fi bulbs (two Tuya, one Yeelight) from the phone, without any cloud in the path.

Runs on a Windows machine on the same LAN, serves a single page on port 8090 and talks to each bulb over its local protocol.

## Why

Cloud apps stop working when the internet drops, and they add a round trip to every command. These bulbs support local control, so the commands go straight to the device.

## Supported devices

| Device | Protocol | Notes |
|---|---|---|
| Tuya bulbs | TCP 6668, protocol 3.4 or 3.5 | needs `id` and `local_key` per device |
| Yeelight | TCP 55443, LAN control | needs LAN Control enabled in the Yeelight app |

Tuya devices are provisioned through the Tuya IoT Cloud once, only to read the local keys. After that the app never touches the cloud.

## Running

```
python luzes_app.py
```

Then open `http://127.0.0.1:8090`, or the machine IP from the phone.

Configuration lives outside the repo, at `%LOCALAPPDATA%/hermes/luzes.json`:

```json
{
  "luz_do_espelho": {"tipo": "tuya", "ip": "192.168.3.14", "id": "...", "key": "...", "ver": 3.5},
  "luz_da_mesa":    {"tipo": "tuya", "ip": "192.168.3.3",  "id": "...", "key": "...", "ver": 3.4},
  "luz_do_teto":    {"tipo": "yeelight", "ip": "192.168.3.22"}
}
```

## API

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/api/status` | | state of every device |
| POST | `/api/acao` | `{"dispositivo":"luz_da_mesa","acao":"bright","valor":30}` | applies one action |
| POST | `/api/mibox` | `{"acao":"home"}` | sends a key to the TV box |
| POST | `/api/cena` | `{"nome":"jantar"}` | applies a scene |
| POST | `/api/chat` | `{"texto":"deixa tudo verde"}` | interprets the request and applies it |

Actions: `on`, `off`, `bright` (1-100), `temp` (0 warm, 100 cold), `rgb` (`#rrggbb`).

## The assistant

The chat endpoint tries a local LLM first (Ollama, if it is running), then falls back to a keyword parser. The fallback handles scenes, colours, on/off, brightness and tone, so the panel keeps answering when the model is unavailable.

Scene words are matched before the model runs, because a small model tends to turn every light on when a scene is described in prose.

## Install as an app

The page ships a manifest and icons, so Safari can add it to the home screen and it opens full screen.

## License

MIT
