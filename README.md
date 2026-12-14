# Home Display

A web-based home camera display system that renders multiple camera feeds with real-time alerts, camera health tracking, motion-weighted selection, and a scrolling news ticker. Designed to run on a local network and be served directly or behind an nginx reverse proxy.

## Features

- **Single and multi-camera views**: Cycles through active cameras one at a time or in a 2x2 grid when 4 or more cameras are available, switching modes every 5 minutes and rotating slots every ~30 seconds.
- **Snapshot polling and fallback placeholder**: Fetches camera frames directly from snapshot endpoints every 1 second (or renders a stream directly when `url === snapshot`). Cameras that have not yet delivered a frame or stall for 10 seconds display `test_card.jpg` with a `CAM-<id>` label.
- **Camera health tracking**: Checks camera status every 60 seconds via proxied `/camera-status` and `/dahners-status` endpoints (falling back to direct snapshot probes). Cameras are removed from rotation after 3 consecutive health failures or 10 consecutive snapshot poll failures, and restored automatically when they come back online.
- **Time-based activation**: Uses SunCalc (`52.3, -1.5`) to check sunrise/sunset and activate `"day"`, `"night"`, or `"both"` cameras automatically.
- **Interactive controls**:
  - Tap the green status dot in the corner to toggle individual cameras on or off; manual selections persist in `localStorage` for 3 hours before reverting to automatic scheduling.
  - Tap the feed to advance to the next camera (or refresh the grid).
  - Long-press (500ms) a camera to pin it full-screen for 5 minutes; tap to cycle while pinned or long-press again to unpin.
- **Real-time events (SSE)**: Supports `alert`, `log`, `show`, `detection`, `motion`, and `reload` channels over Server-Sent Events. Alerts mentioning `porch` or `doorbell` also display the configured porch camera (`camera-4`).
- **Motion-weighted selection**: Motion events within the last 1 minute force a camera onto the display without triggering the flashing overlay; motion up to 15 minutes old increases selection weight while preserving existing grid slots where possible.
- **News ticker**: Reads headlines from `/tmp/headlines.json` and scrolls them across the bottom of the screen.
- **Auto-reload**: Reloads the page on a 4-hour schedule (UTC) and reconnects or reloads if the SSE stream goes silent.

## Installation

Requires Python 3.10+.

```bash
pip3 install -r requirements.txt
```

Or install as a package:

```bash
pip3 install -e .
```

## Quick Start

Start the Flask server (defaults to `0.0.0.0:20200`):

```bash
python3 run_server.py
# or
python3 -m home_display
```

Run in debug mode on port `20201`:

```bash
python3 run_server.py --debug
```

Open `http://localhost:20200` (or `http://localhost:20201` in debug mode) in a browser.

Send events using the CLI tools:

```bash
python3 -m home_display.cli.alert "Front Door" "#FF0000"
python3 -m home_display.cli.send_log "System Armed" "#00FF00"
python3 -m home_display.cli.show 1
python3 -m home_display.cli.reload
```

## Deployment

The production instance runs on `ssh home` in a `screen` session named `home_display`, served at `http://home.lan/display/` via nginx:

```bash
./build.sh              # Full deploy (sync, install deps, restart server)
./build.sh frontend     # Frontend-only deploy (no restart needed)
./build.sh serve        # Local debug server on port 20201
./build.sh status       # Check remote server status
```

See `DEPLOY.md` for deployment details.

## Configuration

Cameras are configured in the `all_cameras` array in `home_display/static/js/display.js`:

```javascript
const all_cameras = [
    { id: 1,    url: "http://home.lan:20100/stream/1",  snapshot: "http://home.lan:20100/image/1",     time: "day"  },
    { id: 3,    url: "http://home.lan:20100/stream/3",  snapshot: "http://home.lan:20100/image/3",     time: "both" },
    { id: 'd0', url: "http://10.0.0.80:8080/camera-0",  snapshot: "http://10.0.0.80:8080/camera-0.jpg", time: "both" },
];
```

`time` accepts `"day"`, `"night"`, or `"both"`. See `USAGE.md` for full HTTP API, CLI, and configuration details.

## Project Structure

```
home_display/
├── build.sh                  # Build and deploy script
├── DEPLOY.md                 # Deployment notes
├── Makefile                  # Server and static asset targets
├── pyproject.toml            # Package metadata and dependencies
├── requirements.txt          # Python dependencies
├── run_server.py             # Server entry point script
├── home_display/
│   ├── __init__.py           # Package version
│   ├── __main__.py           # Module entry point (`python3 -m home_display`)
│   ├── server.py             # Flask server (SSE, news, status proxies, static files)
│   ├── cli/                  # CLI tools (alert, send_log, show, reload)
│   └── static/
│       ├── index.html        # Display page
│       ├── test_card.jpg     # Fallback placeholder image
│       ├── css/display.css   # Layout and overlay styling
│       ├── js/display.js     # Frontend display, polling, health, and SSE logic
│       ├── js/utils.js       # Helper utilities
│       └── external/         # SunCalc and normalize.css
└── tests/
    └── test_server.py        # Flask route tests
```
