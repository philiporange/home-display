# Home Display - Usage Guide

Practical reference for running, configuring, and interacting with `home_display`.

## Installation

Requires Python 3.10+ (`pyproject.toml`).

```bash
pip3 install -r requirements.txt
```

Dependencies:
- `flask>=2.0.0` (web server)
- `requests>=2.25.0` (HTTP client used by CLI tools)

## Running the Server

The server can be started with `run_server.py` or as a Python module. Both support the same flags:

```bash
python3 run_server.py                              # 0.0.0.0:20200
python3 run_server.py --debug                      # 0.0.0.0:20201 (Flask debug mode)
python3 run_server.py --port 8080                  # Custom port
python3 run_server.py --host 127.0.0.1 --port 8080 # Custom host and port
```

Module invocation:

```bash
python3 -m home_display
python3 -m home_display --debug
python3 -m home_display --host 127.0.0.1 --port 8080
```

Direct server invocation (`home_display/server.py` only parses `--debug`):

```bash
python3 -m home_display.server          # 0.0.0.0:20200
python3 -m home_display.server --debug  # 0.0.0.0:20201
```

### CLI Options (`run_server.py` / `python3 -m home_display`)

| Flag | Default | Description |
| --- | --- | --- |
| `--debug` | `False` | Enable Flask debug mode and default port `20201` |
| `--port` | `20200` (`20201` with `--debug`) | Port to bind to |
| `--host` | `0.0.0.0` | Host interface to bind to |

Open `http://localhost:20200` (or the configured host/port) in a browser to view the display.

## CLI Tools

The CLI scripts in `home_display/cli/` send JSON POST requests to the server's `/events/<channel>` endpoints.

### Send Alert

Displays a full-screen alert overlay for 10 seconds:

```bash
python3 -m home_display.cli.alert <text> <color>
```

Example:

```bash
python3 -m home_display.cli.alert "Motion Detected!" "#FF0000"
```

Default endpoint: `http://home.lan:20200/events/alert`. Exits without sending if fewer or more than 2 arguments are provided.

### Send Log Message

Displays a log banner at the bottom of the screen for 10 seconds:

```bash
python3 -m home_display.cli.send_log <text> <color>
```

Example:

```bash
python3 -m home_display.cli.send_log "System Armed" "#00FF00"
```

Default endpoint: `http://home.lan:20200/events/log`. Exits without sending if fewer or more than 2 arguments are provided.

### Show Specific Camera

Displays a camera full-screen in the `#show` overlay for 30 seconds by default:

```bash
python3 -m home_display.cli.show <stream_id>
```

Examples:

```bash
python3 -m home_display.cli.show 1
python3 -m home_display.cli.show d0
```

Default endpoint: `http://10.0.0.10:12345/events/show`.

### Trigger Reload

Reloads all connected browser clients:

```bash
python3 -m home_display.cli.reload
```

Default endpoint: `http://home.lan:20200/events/reload`.

## HTTP API Reference

All responses include `Access-Control-Allow-Origin: *`.

### `GET /`

Serves `home_display/static/index.html`.

### `GET /<path:path>`

Serves static files from `home_display/static/` with MIME types mapped for `.js` (`text/javascript`), `.css` (`text/css`), `.jpg` (`image/jpeg`), and `text/plain` otherwise.

### `GET /news`

Reads `/tmp/headlines.json` and returns a JSON array of ticker items. Returns `[]` if the file does not exist.

Expected `/tmp/headlines.json` format:

```json
[
    {"summary": "Headline one"},
    {"summary": "Headline two"}
]
```

Response format:

```json
[
    {"text": "Headline one", "type": "headline"},
    {"text": "Headline two", "type": "headline"}
]
```

### `GET /camera-status`

Proxies `GET http://home.lan:20100/status` (5-second timeout) and returns the JSON response. Returns `{}` with HTTP `502` on connection error.

### `GET /dahners-status`

Proxies `GET http://10.0.0.80:8080/status` (5-second timeout) and returns the JSON response. Returns `{}` with HTTP `502` on connection error.

### `GET /events` and `GET /events/<channel>`

Opens a Server-Sent Events (`text/event-stream`) stream for all channels (`/events`) or a single channel (`/events/<channel>`). Emits `{"ticks": <count>}` keepalive messages when no new events are queued.

### `POST /events/<channel>`

Posts a JSON object to `<channel>` and returns `{"result": "success"}`.

The frontend listens on `/events` and dispatches messages by `_channel` to `window.event_<channel>_cb`:

| Channel | Payload Fields | Frontend Behavior |
| --- | --- | --- |
| `alert` | `text`, `color` (default `#CCC`), optional metadata (`type`, `name`, `source`, `alert`, `location`, `event`) | Full-screen alert overlay for 10s. If any of those fields contain `porch` or `doorbell` (case-insensitive), also displays `camera-4` (`d4`) in the alert view. |
| `log` | `text`, `color` (default `#CCC`) | Bottom log overlay for 10s. |
| `show` | `stream` (camera ID or full URL), `duration` (ms, optional, default `30000`) | Full-screen camera overlay. |
| `detection` | `stream` / `url` / `stream_id` / `camera_url` / `camera` / `id`, `duration` (ms, optional, default `30000`) | Resolves the camera URL and shows it full-screen via `show()`. |
| `motion` | `stream` / `url` / `stream_id` / `camera_url` / `camera` / `id` | Forces the camera onto the normal display for 1 minute without flashing overlay, and increases its selection weight for 15 minutes. URLs on host `10.0.150.0` are ignored for normal rotation. |
| `reload` | `{}` | Calls `window.location.reload()`. |

#### `curl` Examples

```bash
# Alert
curl -X POST http://localhost:20200/events/alert \
  -H "Content-Type: application/json" \
  -d '{"text": "Porch Motion", "color": "#FF0000"}'

# Log
curl -X POST http://localhost:20200/events/log \
  -H "Content-Type: application/json" \
  -d '{"text": "System ready", "color": "#00FF00"}'

# Show camera for 15 seconds
curl -X POST http://localhost:20200/events/show \
  -H "Content-Type: application/json" \
  -d '{"stream": "1", "duration": 15000}'

# Detection event
curl -X POST http://localhost:20200/events/detection \
  -H "Content-Type: application/json" \
  -d '{"stream_id": "d0", "duration": 20000}'

# Motion event (by stream_id or full URL)
curl -X POST http://localhost:20200/events/motion \
  -H "Content-Type: application/json" \
  -d '{"stream_id": "1"}'

# Reload
curl -X POST http://localhost:20200/events/reload \
  -H "Content-Type: application/json" \
  -d '{}'
```

## Python API

`home_display.server` exposes the Flask app and in-memory message store helpers:

```python
from home_display.server import app, add_message, list_messages

add_message("alert", {"text": "Front Door", "color": "#FF0000"})

# List messages from the last 60 seconds (max_age is in microseconds)
recent_all = list_messages()
recent_alerts = list_messages(channel="alert", max_age=60_000_000)
```

- `add_message(channel, msg)`: Stamps `msg['_t']` with microsecond epoch time (`utime()`), appends it to `messages_store[channel]`, and updates `channel_last_changed`.
- `list_messages(channel=None, max_age=60000000, since=None)`: Returns messages newer than `since` (or `utime() - max_age`). When `channel` is `None`, attaches `_channel` to each returned message.

## Frontend Interaction

- **Status dot (`#ping`)**: Pulses on SSE messages. Tap to open the camera control menu, toggle individual cameras on/off, and see live online/unavailable status. Closing the menu reloads the page. Manual selections persist in `localStorage` for 3 hours before reverting to automatic daylight scheduling.
- **Tap feed**: In single-camera mode, advances to the next camera. In 2x2 grid mode, refreshes the grid. When a camera is pinned, cycles to the next camera and resets the 5-minute pin timer.
- **Long-press feed (500ms)**: Pins the pressed camera full-screen for 5 minutes. Long-press again to unpin and resume normal rotation.

## Configuration

There are no environment variables; configuration lives in source constants:

- **Cameras** (`home_display/static/js/display.js`, `all_cameras`):
  ```javascript
  const all_cameras = [
      { id: 1,    url: "http://home.lan:20100/stream/1",  snapshot: "http://home.lan:20100/image/1",     time: "day"  },
      { id: 'd0', url: "http://10.0.0.80:8080/camera-0",  snapshot: "http://10.0.0.80:8080/camera-0.jpg", time: "both" },
  ];
  ```
  - `id`: Numeric or string ID (`d*` IDs are matched against `/dahners-status` by stripping `camera-` and prefixing `d`).
  - `url`: Camera stream URL.
  - `snapshot`: Snapshot image URL polled every 1s (`SNAPSHOT_POLL_INTERVAL = 1000`). If `url === snapshot`, the frontend renders `url` directly as a live stream instead of polling snapshots.
  - `time`: `"day"`, `"night"`, or `"both"`.
- **Daylight coordinates** (`home_display/static/js/display.js`, `checkDaylight`): Hardcoded to `SunCalc.getTimes(now, 52.3, -1.5)`.
- **Porch alert camera** (`home_display/static/js/display.js`): `PORCH_ALERT_CAMERA_ID = 'camera-4'`.
- **Detection-only camera host** (`home_display/static/js/display.js`): `DETECTION_ONLY_CAMERA_HOST = '10.0.150.0'`.
- **Server status proxies and headlines** (`home_display/server.py`):
  - `HEADLINES_PATH = "/tmp/headlines.json"`
  - `CAMERA_STATUS_URL = "http://home.lan:20100/status"`
  - `DAHNERS_STATUS_URL = "http://10.0.0.80:8080/status"`
- **CLI endpoints** (`home_display/cli/*.py`): Edit `ENDPOINT` in `alert.py`, `send_log.py`, `reload.py`, or `show.py` if targeting a different host or port.

## Deployment

`build.sh` manages deployment to `home` (`/home/sam/Code/home_display`) using `rsync` and a `screen` session named `home_display`:

```bash
./build.sh              # Full deploy (sync, pip3 install, restart screen session)
./build.sh frontend     # Sync home_display/static/ only (no server restart)
./build.sh serve        # Run local debug server on port 20201
./build.sh status       # Check remote screen session and port 20200
```

## Testing

Run the minimal Flask route tests:

```bash
pytest tests/test_server.py
```

## Troubleshooting

- **Test card (`test_card.jpg`) and `CAM-<id>` label shown instead of video**: The browser polls `snapshot` URLs directly every 1s (8s timeout) and shows the test card until a frame loads or if no frame arrives within 10s. Verify the snapshot URL is reachable from the browser (for example, `curl -I http://home.lan:20100/image/1`).
- **Cameras removed from rotation or marked unavailable**: Health checks run every 60s via `/camera-status` and `/dahners-status` (5s timeout, HTTP 502 on upstream failure) and fall back to direct snapshot probes (5s timeout). A camera is marked offline after 3 consecutive health failures or 10 consecutive snapshot poll failures. Check `curl http://localhost:20200/camera-status` and `curl http://localhost:20200/dahners-status`.
- **CLI commands have no effect**: Verify the server is running (`curl http://localhost:20200/`) and check `ENDPOINT` in `home_display/cli/*.py` (note `show.py` defaults to `http://10.0.0.10:12345/events/show`, while the other tools default to `http://home.lan:20200`).
- **News ticker is empty**: Verify `/tmp/headlines.json` exists, contains a valid JSON list of `{"summary": "..."}` objects, and check `curl http://localhost:20200/news`.
- **SSE events not arriving behind nginx**: Ensure proxy buffering is disabled (`proxy_buffering off;`) for the `/display/` location and test `curl -N http://localhost:20200/events`.
