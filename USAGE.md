# Home Display - Usage Guide

A web-based home camera display system that shows multiple MJPEG camera feeds with real-time alerts, camera health tracking, and a scrolling news ticker. Designed to run on a local network with automatic day/night camera scheduling.

## Quick Start

Start the server:

```bash
python3 run_server.py
```

Open your browser to `http://localhost:20200` to view the display.

Send an alert from another terminal:

```bash
python3 -m home_display.cli.alert "Motion Detected!" "#FF0000"
```

## Installation

### Prerequisites

- Python 3.7+
- pip3
- Camera streams available as MJPEG endpoints

### Install Dependencies

```bash
pip3 install -r requirements.txt
```

The main dependencies are:
- Flask (web server)
- requests (HTTP client for CLI tools)

### Project Setup

Clone or download the project:

```bash
git clone <repository-url>
cd home_display
```

## Basic Usage

### Running the Server

**Production mode** (port 20200):
```bash
python3 run_server.py
```

**Debug mode** (port 20201):
```bash
python3 run_server.py --debug
```

**Custom port**:
```bash
python3 run_server.py --port 8080
```

**Custom host binding**:
```bash
python3 run_server.py --host 127.0.0.1 --port 8080
```

Alternatively, run as a module:
```bash
python3 -m home_display              # Production mode
python3 -m home_display --debug      # Debug mode
python3 -m home_display --port 8080  # Custom port
```

### Viewing the Display

Once the server is running, open a web browser and navigate to:

- Production: `http://localhost:20200`
- Debug: `http://localhost:20201`
- Custom: `http://localhost:<your-port>`

The display will show camera feeds in either:
- **Single camera mode**: One camera at a time, cycling every 30 seconds
- **Multi-camera mode**: 2x2 grid of 4 cameras (when 4+ cameras are configured)

The display automatically switches between modes every 5 minutes.

## CLI Tools

All CLI tools send events to the display server via HTTP POST requests.

### Send Alert

Display a full-screen flashing alert with custom text and color:

```bash
python3 -m home_display.cli.alert <text> <color>
```

**Examples:**

```bash
# Red alert
python3 -m home_display.cli.alert "Motion Detected!" "#FF0000"

# Yellow warning
python3 -m home_display.cli.alert "Package Delivered" "#FFFF00"

# Custom pink alert
python3 -m home_display.cli.alert "Door Open" "#FF00FF"
```

The alert appears as a full-screen overlay with the specified background color and large text. Alerts can optionally include a camera view.

### Send Log Message

Display a log message at the bottom of the screen:

```bash
python3 -m home_display.cli.send_log <text> <color>
```

**Examples:**

```bash
# Green success message
python3 -m home_display.cli.send_log "System Armed" "#00FF00"

# Blue info message
python3 -m home_display.cli.send_log "Temperature: 72°F" "#0088FF"
```

Log messages appear as a bar at the bottom 25% of the screen with the specified background color.

### Show Specific Camera

Force display of a specific camera stream with a flashing border:

```bash
python3 -m home_display.cli.show <stream_id>
```

**Examples:**

```bash
# Show camera 1
python3 -m home_display.cli.show 1

# Show camera 3
python3 -m home_display.cli.show 3

# Show Dahner's camera 0
python3 -m home_display.cli.show d0
```

The camera appears in a full-screen view with an animated flashing white border for emphasis.

### Trigger Reload

Force all connected browsers to reload the page:

```bash
python3 -m home_display.cli.reload
```

**Example:**

```bash
python3 -m home_display.cli.reload
```

This is useful after updating the frontend code or configuration.

## Configuration

### Camera Setup

Edit `home_display/static/js/display.js` and modify the `all_cameras` array:

```javascript
const all_cameras = [
    {
        id: 1,
        url: "http://home.lan:20100/stream/1",
        snapshot: "http://home.lan:20100/image/1",
        time: "day"
    },
    {
        id: 2,
        url: "http://home.lan:20100/stream/2",
        snapshot: "http://home.lan:20100/image/2",
        time: "both"
    },
    {
        id: 3,
        url: "http://home.lan:20100/stream/3",
        snapshot: "http://home.lan:20100/image/3",
        time: "night"
    },
    {
        id: 'd0',
        url: "http://10.0.0.80:8080/camera-0",
        snapshot: "http://10.0.0.80:8080/camera-0/snapshot",
        time: "both"
    }
];
```

**Camera Properties:**

- `id`: Unique identifier (number or string)
- `url`: MJPEG stream URL
- `snapshot`: Snapshot image URL for health checks
- `time`: When to activate this camera
  - `"day"`: Only during daylight hours (sunrise to sunset)
  - `"night"`: Only during nighttime hours (sunset to sunrise)
  - `"both"`: Always active (24/7)

### News Ticker Configuration

The news ticker reads headlines from `/tmp/headlines.json`. Create this file with the following format:

```json
[
    {
        "summary": "Breaking: Scientists discover new planet"
    },
    {
        "summary": "Local team wins championship"
    },
    {
        "summary": "Weather: Sunny skies expected tomorrow"
    }
]
```

**Example creating headlines file:**

```bash
cat > /tmp/headlines.json << 'EOF'
[
    {"summary": "Stock market reaches new high"},
    {"summary": "New restaurant opens downtown"},
    {"summary": "Road construction on Main St to begin Monday"}
]
EOF
```

The ticker will automatically display these stories scrolling at the bottom of the screen.

### Server Configuration

**Default Endpoints:**

The CLI tools default to `http://home.lan:20200` as the server address. To change this, edit the `ENDPOINT` variable in each CLI tool:

- `home_display/cli/alert.py` → `ENDPOINT = "http://home.lan:20200/events/alert"`
- `home_display/cli/send_log.py` → `ENDPOINT = "http://home.lan:20200/events/log"`
- `home_display/cli/reload.py` → `ENDPOINT = "http://home.lan:20200/events/reload"`
- `home_display/cli/show.py` → `ENDPOINT = "http://10.0.0.10:12345/events/show"`

**Camera Status Proxies:**

The server proxies two camera status endpoints:
- Main cameras: `http://home.lan:20100/status` → available at `/camera-status`
- Dahners cameras: `http://10.0.0.80:8080/status` → available at `/dahners-status`

Edit these URLs in `home_display/server.py`:

```python
CAMERA_STATUS_URL = "http://home.lan:20100/status"
DAHNERS_STATUS_URL = "http://10.0.0.80:8080/status"
```

## API Reference

### HTTP Endpoints

#### `GET /`
Serves the main display HTML page.

**Response:** HTML page

---

#### `GET /news`
Returns news ticker stories.

**Response:** JSON array

```json
[
    {
        "text": "Breaking: Scientists discover new planet",
        "type": "headline"
    }
]
```

---

#### `GET /events`
Server-Sent Events stream for all channels.

**Response:** `text/event-stream`

**Example:**
```javascript
const evtSource = new EventSource('/events');
evtSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    console.log(data);
};
```

---

#### `GET /events/<channel>`
Server-Sent Events stream for a specific channel.

**Channels:**
- `alert`: Alert messages
- `log`: Log messages
- `show`: Camera show events
- `reload`: Page reload events
- `motion`: Motion detection events

**Response:** `text/event-stream`

**Example:**
```javascript
const evtSource = new EventSource('/events/alert');
evtSource.onmessage = (event) => {
    const alert = JSON.parse(event.data);
    showAlert(alert.text, alert.color);
};
```

---

#### `POST /events/<channel>`
Send a message to a specific channel.

**Request Body:** JSON

**Alert example:**
```bash
curl -X POST http://localhost:20200/events/alert \
  -H "Content-Type: application/json" \
  -d '{"text": "Alert!", "color": "#FF0000"}'
```

**Log example:**
```bash
curl -X POST http://localhost:20200/events/log \
  -H "Content-Type: application/json" \
  -d '{"text": "System ready", "color": "#00FF00"}'
```

**Show example:**
```bash
curl -X POST http://localhost:20200/events/show \
  -H "Content-Type: application/json" \
  -d '{"stream": "1"}'
```

**Reload example:**
```bash
curl -X POST http://localhost:20200/events/reload \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Response:**
```json
{"result": "success"}
```

---

#### `POST /events/motion`
Send motion detection event to influence camera selection.

**Request Body:** JSON with either `stream` (URL) or `stream_id`

**Example:**
```bash
curl -X POST http://localhost:20200/events/motion \
  -H "Content-Type: application/json" \
  -d '{"stream_id": "1"}'
```

Or:
```bash
curl -X POST http://localhost:20200/events/motion \
  -H "Content-Type: application/json" \
  -d '{"stream": "http://home.lan:20100/stream/1"}'
```

Motion events affect camera selection:
- Motion within last 1 minute: Camera forced to display without flashing overlay
- Motion within last 15 minutes: Camera gets higher selection weight in rotation

---

#### `GET /camera-status`
Proxy to main camera server status endpoint.

**Response:** JSON (format depends on camera server)

---

#### `GET /dahners-status`
Proxy to Dahners camera server status endpoint.

**Response:** JSON (format depends on camera server)

---

### Python API

#### Server Functions

**`add_message(channel, msg)`**

Add a message to a channel's message store.

```python
from home_display.server import add_message

add_message('alert', {
    'text': 'Motion detected!',
    'color': '#FF0000'
})
```

**Parameters:**
- `channel` (str): Channel name
- `msg` (dict): Message data

---

**`list_messages(channel=None, max_age=60000000, since=None)`**

List messages from the store.

```python
from home_display.server import list_messages

# Get all messages
messages = list_messages()

# Get messages from specific channel
alerts = list_messages(channel='alert')

# Get recent messages (last 60 seconds)
recent = list_messages(max_age=60000000)
```

**Parameters:**
- `channel` (str, optional): Filter by channel
- `max_age` (int): Maximum age in microseconds
- `since` (int, optional): Timestamp in microseconds

**Returns:** List of message dicts

---

## Common Patterns

### Integration with Motion Detection System

If you have a motion detection system, integrate it to automatically highlight cameras with activity:

```python
import requests

def on_motion_detected(camera_id):
    """Called when motion is detected on a camera"""
    requests.post('http://localhost:20200/events/motion',
                  json={'stream_id': camera_id})
```

### Scheduled Alerts

Use cron or systemd timers to send scheduled alerts:

```bash
# Add to crontab (crontab -e)
# Alert every day at 8 AM
0 8 * * * python3 -m home_display.cli.alert "Good Morning!" "#00AAFF"

# Log message every hour
0 * * * * python3 -m home_display.cli.send_log "System check: OK" "#00FF00"
```

### Home Automation Integration

Integrate with Home Assistant, openHAB, or other automation systems:

```yaml
# Home Assistant automation example
automation:
  - alias: "Front door motion alert"
    trigger:
      - platform: state
        entity_id: binary_sensor.front_door_motion
        to: 'on'
    action:
      - service: shell_command.home_display_alert
        data:
          message: "Front Door Motion"
          color: "#FF6600"

shell_command:
  home_display_alert: >
    python3 -m home_display.cli.alert "{{ message }}" "{{ color }}"
```

### Display on Startup

Run the display server automatically on system boot using systemd:

```bash
# Create /etc/systemd/system/home-display.service
[Unit]
Description=Home Display Server
After=network.target

[Service]
Type=simple
User=sam
WorkingDirectory=/home/sam/Code/home_display
ExecStart=/usr/bin/python3 /home/sam/Code/home_display/run_server.py
Restart=always

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable home-display
sudo systemctl start home-display
```

### Custom Alert with Camera View

Send an alert that includes a camera snapshot:

```bash
# This requires the frontend to handle the camera_id field
curl -X POST http://localhost:20200/events/alert \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Package Delivered!",
    "color": "#00AA00",
    "camera_id": "1"
  }'
```

## Examples

### Example 1: Basic Display Setup

**Setup with 4 cameras:**

1. Edit `home_display/static/js/display.js`:

```javascript
const all_cameras = [
    { id: 1, url: "http://192.168.1.100:8080/stream",
      snapshot: "http://192.168.1.100:8080/snapshot", time: "both" },
    { id: 2, url: "http://192.168.1.101:8080/stream",
      snapshot: "http://192.168.1.101:8080/snapshot", time: "day" },
    { id: 3, url: "http://192.168.1.102:8080/stream",
      snapshot: "http://192.168.1.102:8080/snapshot", time: "night" },
    { id: 4, url: "http://192.168.1.103:8080/stream",
      snapshot: "http://192.168.1.103:8080/snapshot", time: "both" }
];
```

2. Start the server:
```bash
python3 run_server.py
```

3. Open browser to `http://localhost:20200`

**Expected output:** Display shows cameras in 2x2 grid, cycling to single-camera mode every 5 minutes. Cameras 2 and 3 activate/deactivate based on sunrise/sunset times.

---

### Example 2: Doorbell Integration

**Send alert when doorbell is pressed:**

```python
#!/usr/bin/env python3
# doorbell_monitor.py

import requests
import time
from gpiozero import Button

DISPLAY_URL = "http://localhost:20200"
doorbell = Button(17)  # GPIO pin 17

def on_doorbell_press():
    # Show front door camera
    requests.post(f'{DISPLAY_URL}/events/show',
                  json={'stream': '1'})

    # Send alert
    requests.post(f'{DISPLAY_URL}/events/alert',
                  json={
                      'text': 'DOORBELL',
                      'color': '#0088FF'
                  })

doorbell.when_pressed = on_doorbell_press

print("Monitoring doorbell...")
while True:
    time.sleep(1)
```

**Expected behavior:** When doorbell button is pressed, camera 1 appears full-screen with flashing border, and blue "DOORBELL" alert displays.

---

### Example 3: Temperature Monitor

**Display temperature updates:**

```python
#!/usr/bin/env python3
# temperature_logger.py

import requests
import time

DISPLAY_URL = "http://localhost:20200"

def read_temperature():
    # Read from your temperature sensor
    # This is a placeholder
    import random
    return random.uniform(65.0, 75.0)

def update_display():
    temp = read_temperature()

    if temp > 80:
        color = "#FF0000"  # Red - too hot
        message = f"High Temp: {temp:.1f}°F"
    elif temp < 60:
        color = "#0088FF"  # Blue - too cold
        message = f"Low Temp: {temp:.1f}°F"
    else:
        color = "#00FF00"  # Green - normal
        message = f"Temp: {temp:.1f}°F"

    requests.post(f'{DISPLAY_URL}/events/log',
                  json={'text': message, 'color': color})

while True:
    update_display()
    time.sleep(300)  # Update every 5 minutes
```

**Expected output:** Log message at bottom of screen updates every 5 minutes with temperature reading, color-coded by temperature range.

---

### Example 4: News Ticker Updater

**Fetch news and update ticker:**

```python
#!/usr/bin/env python3
# news_updater.py

import requests
import json

def fetch_news():
    # Example: fetch from news API
    # This is a placeholder
    return [
        {"title": "Tech stocks rally on earnings"},
        {"title": "Local weather: Sunny and warm"},
        {"title": "New cafe opens on Main Street"}
    ]

def update_headlines():
    stories = fetch_news()

    # Format for home display
    headlines = [{"summary": story["title"]} for story in stories]

    # Write to headlines file
    with open('/tmp/headlines.json', 'w') as f:
        json.dump(headlines, f, indent=2)

    print(f"Updated {len(headlines)} headlines")

if __name__ == "__main__":
    update_headlines()
```

Run periodically:
```bash
# Add to crontab to run every hour
0 * * * * python3 /path/to/news_updater.py
```

**Expected output:** News ticker at bottom of display updates with fresh headlines every hour.

---

### Example 5: Manual Camera Control

**Toggle specific cameras on/off from the web interface:**

1. Open display in browser: `http://localhost:20200`
2. Click the green status dot in the top-right corner
3. Camera control menu appears showing all cameras
4. Click camera buttons to enable/disable individual cameras
5. Active cameras show with green border and glow
6. Inactive cameras are grayed out
7. Unavailable cameras (health check failed) show red flashing border
8. Manual selections persist for 3 hours before reverting to automatic

**Expected behavior:** You can interactively control which cameras appear in the rotation without editing code.

---

## Deployment

### Production Deployment

The project includes a deployment script for remote servers:

```bash
# Full deploy (sync, install deps, restart server)
./build.sh

# Frontend-only deploy (no restart needed)
./build.sh frontend

# Check remote server status
./build.sh status
```

**Deployment configuration** is in `build.sh`:
- Remote host: `home`
- Remote directory: `/home/sam/Code/home_display`
- Server runs in a `screen` session named `home_display`

### Nginx Reverse Proxy

Example nginx configuration:

```nginx
location /display/ {
    proxy_pass http://127.0.0.1:20200/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_cache_bypass $http_upgrade;
    proxy_buffering off;
}
```

Access at `http://yourserver.com/display/`

### Running in Screen

For persistent background execution:

```bash
# Start in screen
screen -dmS home_display python3 run_server.py

# Attach to see output
screen -r home_display

# Detach: Press Ctrl+A, then D

# Kill session
screen -S home_display -X quit
```

## Troubleshooting

### Camera Streams Not Appearing

**Symptom:** Black screen or "CAM-X" label shows instead of video

**Solutions:**

1. Check camera URLs are correct:
   ```bash
   # Test MJPEG stream
   curl -I http://home.lan:20100/stream/1
   # Should return: Content-Type: multipart/x-mixed-replace
   ```

2. Verify cameras are accessible from the display server:
   ```bash
   # Test from server
   curl http://home.lan:20100/image/1 -o test.jpg
   ```

3. Check browser console for errors (F12 → Console tab)

4. Ensure snapshot URLs are correct for health checks

---

### CLI Tools Not Working

**Symptom:** CLI commands complete but nothing happens on display

**Solutions:**

1. Verify server is running:
   ```bash
   curl http://localhost:20200/
   # Should return HTML
   ```

2. Check endpoint URLs in CLI tools match your server address:
   ```bash
   grep ENDPOINT home_display/cli/*.py
   ```

3. Test with curl directly:
   ```bash
   curl -X POST http://localhost:20200/events/alert \
     -H "Content-Type: application/json" \
     -d '{"text": "Test", "color": "#FF0000"}'
   ```

4. Check server logs for errors

---

### Display Not Updating

**Symptom:** Display shows old content, doesn't update with new cameras/changes

**Solutions:**

1. Hard refresh the browser: `Ctrl+Shift+R` (Windows/Linux) or `Cmd+Shift+R` (Mac)

2. Trigger reload via CLI:
   ```bash
   python3 -m home_display.cli.reload
   ```

3. Clear browser cache

4. Check browser console for JavaScript errors

---

### News Ticker Not Showing

**Symptom:** No news ticker at bottom of screen

**Solutions:**

1. Verify headlines file exists and is readable:
   ```bash
   cat /tmp/headlines.json
   ```

2. Check JSON format is valid:
   ```bash
   python3 -c "import json; json.load(open('/tmp/headlines.json'))"
   ```

3. Create headlines file with test content:
   ```bash
   echo '[{"summary": "Test headline"}]' > /tmp/headlines.json
   ```

4. Check `/news` endpoint:
   ```bash
   curl http://localhost:20200/news
   ```

---

### Camera Health Checks Failing

**Symptom:** Cameras marked unavailable (red flashing border in control menu)

**Solutions:**

1. Test snapshot endpoint manually:
   ```bash
   curl http://home.lan:20100/image/1 -o snapshot.jpg
   ```

2. Check timeout settings - server uses 5 second timeout for health checks

3. Verify snapshot URLs are configured correctly in camera definitions

4. Check camera server logs for errors

---

### Server Won't Start

**Symptom:** `python3 run_server.py` fails or crashes

**Solutions:**

1. Check port is not already in use:
   ```bash
   # Check if port 20200 is in use
   lsof -i :20200
   # or
   netstat -tuln | grep 20200
   ```

2. Try a different port:
   ```bash
   python3 run_server.py --port 8080
   ```

3. Check dependencies are installed:
   ```bash
   pip3 install -r requirements.txt
   ```

4. Review error messages for missing modules or permissions issues

---

### SSE Connection Issues

**Symptom:** Alerts/logs don't appear, browser shows EventSource errors

**Solutions:**

1. Check browser supports Server-Sent Events (all modern browsers do)

2. Verify CORS headers are being sent (they should be by default)

3. Test SSE endpoint directly:
   ```bash
   curl -N http://localhost:20200/events/alert
   ```

4. Check for proxy/firewall issues blocking long-lived connections

5. If behind nginx, ensure proxy is configured for SSE:
   ```nginx
   proxy_buffering off;
   proxy_cache off;
   proxy_set_header Connection '';
   ```

---

## FAQ

**Q: How many cameras can I display?**

A: The display automatically adapts:
- 1-3 cameras: Single camera mode only
- 4+ cameras: Alternates between single and 2x2 grid mode every 5 minutes
- In grid mode, 4 cameras are shown at once
- All cameras rotate through single-camera view

**Q: Can I change the rotation interval?**

A: Yes, edit `home_display/static/js/display.js` and modify the timing constants.

**Q: How do I add more than 4 cameras to the grid?**

A: The grid is fixed at 2x2 (4 cameras). For more cameras, they'll rotate into the available grid slots. You can modify the frontend to support larger grids by editing the HTML and CSS.

**Q: What format should camera streams be?**

A: MJPEG (Motion JPEG) format. The `url` field should point to an MJPEG stream, and the `snapshot` field should return a single JPEG image.

**Q: Can I use RTSP cameras?**

A: Not directly. You'll need to transcode RTSP to MJPEG first using a tool like:
- ffmpeg
- motion
- vlc
- dedicated MJPEG proxy server

**Q: How do I change sunrise/sunset calculation?**

A: The frontend uses SunCalc library. Edit `home_display/static/js/display.js` to change the latitude/longitude coordinates used for sun position calculations.

**Q: Can I customize alert duration?**

A: Yes, edit the JavaScript in `home_display/static/js/display.js` to modify how long alerts are displayed.

**Q: Does this work on mobile devices?**

A: Yes, the display is responsive and works on tablets and phones. It's optimized for landscape orientation for best viewing.

**Q: How do I secure the server?**

A: The server has no built-in authentication. Deploy behind a reverse proxy with authentication, use firewall rules, or add authentication middleware to the Flask app.

**Q: Can I run multiple displays?**

A: Yes, run multiple instances on different ports, or have multiple browsers connect to the same server instance. All connected clients receive the same events.

**Q: How do I backup my configuration?**

A: The main configuration is in `home_display/static/js/display.js`. Back up this file along with any custom CLI endpoint modifications.