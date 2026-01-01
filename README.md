# Home Display

A web-based home camera display system that shows multiple camera feeds with real-time alerts and notifications.

## Features

- **Multiple camera views**: Switch between single camera and multi-camera (grid) display modes
- **Real-time notifications**: Display alerts and log messages via Server-Sent Events
- **Camera management**: Interactive menu to enable/disable individual cameras
- **Time-based activation**: Automatically activates cameras based on daylight/nighttime
- **News ticker**: Displays scrolling news headlines at the bottom of the screen
- **Responsive design**: Automatic periodic refresh and mode switching

## Installation

Install dependencies:

```bash
make install
```

Or manually:

```bash
pip install -r requirements.txt
```

## Usage

Run the server:

```bash
make run
```

Or run in debug mode on port 20201:

```bash
make debug
```

Or run directly:

```bash
python3 -m home_display.server
```

Or use the run script with options:

```bash
python3 run_server.py              # Run on port 20200
python3 run_server.py --debug      # Run on port 20201 (debug mode)
python3 run_server.py --port 8080  # Run on custom port
```

The display will be available at `http://localhost:20200/`

## CLI Tools

The package includes several CLI tools for interacting with the display:

- `python3 -m home_display.cli.alert` - Send alert messages to the display
- `python3 -m home_display.cli.send_log` - Send log messages to the display
- `python3 -m home_display.cli.show` - Show a specific camera stream
- `python3 -m home_display.cli.reload` - Trigger a reload of the display

## Project Structure

```
home_display/
├── home_display/          # Python package
│   ├── server.py          # Flask server
│   ├── cli/               # CLI tools
│   └── static/            # Frontend files
│       ├── index.html
│       ├── css/           # Stylesheets
│       ├── js/            # JavaScript modules
│       └── external/      # Third-party libraries
├── requirements.txt
└── Makefile
```

## Configuration

The server expects camera streams to be available at `http://home.lan:20100/stream/{id}` where `{id}` is the camera number (1-8).

News headlines are read from `/tmp/headlines.json`.

## Camera Configuration

Edit the `all_cameras` array in `static/js/display.js` to configure camera URLs and time-based activation:

```javascript
const all_cameras = [
    { id: 1, url: "http://home.lan:20100/stream/1", time: "day" },
    { id: 2, url: "http://home.lan:20100/stream/2", time: "both" },
    // ...
];
```

Time options:
- `"day"`: Only active during daylight hours
- `"night"`: Only active during nighttime
- `"both"`: Always active
