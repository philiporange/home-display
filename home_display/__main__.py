"""
Entry point for running home_display as a module.

Usage:
    python -m home_display              # Run server on port 20200
    python -m home_display --debug      # Run server on port 20201
    python -m home_display --port 8080  # Run on custom port
"""

from home_display.server import app
import argparse


def main():
    parser = argparse.ArgumentParser(description='Run the Home Display server')
    parser.add_argument('--debug', action='store_true', help='Run in debug mode')
    parser.add_argument('--port', type=int, help='Port to run the server on')
    parser.add_argument('--host', type=str, default='0.0.0.0', help='Host to bind to')

    args = parser.parse_args()

    if args.port:
        port = args.port
    elif args.debug:
        port = 20201
    else:
        port = 20200

    print(f"Starting Home Display server on {args.host}:{port}")
    if args.debug:
        print("Running in DEBUG mode")

    app.run(host=args.host, port=port, debug=args.debug, threaded=True)


if __name__ == "__main__":
    main()
