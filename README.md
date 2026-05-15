# Home Display

A web-based home camera display system that shows multiple MJPEG camera feeds with real-time alerts, camera health tracking, and a news ticker. Designed to run on a local network, served via nginx reverse proxy.

## Features

- **Single and multi-camera views**: Cycles through cameras individually, or shows a 2x2 grid when 4+ cameras are available. Switches between modes every 5 minutes.
- **Camera health tracking**: Probes cameras every 60s. After 3 consecutive failures a camera is removed from rotation. Restored automatically when it comes back online.
- **Animated static placeholder**: Cameras that haven't delivered a frame yet show an animated TV-static overlay with the camera name (e.g. "CAM-4").
- **Time-based activation**: Uses SunCalc to determine sunrise/sunset and activates day-only, night-only, or always-on cameras automatically.
- **Manual camera control**: Tap the green status dot to open a menu for enabling/disabling individual cameras. Manual selections persist for 3 hours before reverting to automatic.
- **Real-time notifications**: Alerts, log messages, camera show events, and motion-based camera selection via Server-Sent Events.
- **News ticker**: Scrolling headlines at the bottom, read from `/tmp/headlines.json`.
- **Auto-refresh**: Camera feeds refresh every ~30s. Full page reload every 4 hours.

## Deployment

The production display runs on `ssh home`, served at `http://home.lan/display/` via nginx.

```bash
./build.sh              # Full deploy (sync, install deps, restart server)
./build.sh frontend     # Frontend-only deploy (no restart needed)
./build.sh serve        # Local test server on port 20201
./build.sh status       # Check remote server status
```

See `DEPLOY.md` for details. Rollback instructions are in `DOWNGRADE.md` on the remote host.

## CLI Tools

```bash
python3 -m home_display.cli.alert <text> <color>    # Send alert overlay
python3 -m home_display.cli.send_log <text> <color>  # Send log message
python3 -m home_display.cli.show <stream_id>         # Show specific camera
python3 -m home_display.cli.reload                   # Trigger browser reload
```

## Motion Events

POST motion notifications to `/events/motion` with either a `stream` URL or `stream_id`. Streams with motion in the last minute are forced onto the normal display without triggering the flashing show overlay. Motion up to 15 minutes old increases that stream's selection weight, and grid updates preserve existing slot positions where possible.

## Configuration

Camera streams are expected at `http://home.lan:20100/stream/{id}` with snapshot images at `http://home.lan:20100/image/{id}`. Health checks use the snapshot endpoint.

Edit the `all_cameras` array in `home_display/static/js/display.js`:

```javascript
const all_cameras = [
    { id: 1, url: "http://home.lan:20100/stream/1", time: "day" },
    { id: 2, url: "http://home.lan:20100/stream/2", time: "both" },
    // ...
];
```

Time options: `"day"` (daylight only), `"night"` (nighttime only), `"both"` (always active).

## Project Structure

```
home_display/
├── build.sh               # Build and deploy script
├── run_server.py           # Server entry point
├── home_display/
│   ├── server.py           # Flask server (SSE, news, static files)
│   ├── cli/                # CLI tools (alert, log, show, reload)
│   └── static/
│       ├── index.html
│       ├── css/display.css
│       ├── js/display.js   # Main frontend logic
│       ├── js/utils.js
│       └── external/       # SunCalc, normalize.css
├── requirements.txt
└── Makefile
```
