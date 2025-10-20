#!/usr/bin/env python3
"""
Entry point script for running the Home Display server.

This script provides a convenient way to start the Flask server that powers
the home camera display system. It supports debug mode and custom port configuration.

Usage:
    python run_server.py              # Run on port 20200 (production)
    python run_server.py --debug      # Run on port 20201 (debug mode)
    python run_server.py --port 8080  # Run on custom port
"""

import sys
import argparse
from home_display.server import app


def main():
    parser = argparse.ArgumentParser(description='Run the Home Display server')
    parser.add_argument('--debug', action='store_true', help='Run in debug mode')
    parser.add_argument('--port', type=int, help='Port to run the server on')
    parser.add_argument('--host', type=str, default='0.0.0.0', help='Host to bind to (default: 0.0.0.0)')

    args = parser.parse_args()

    # Determine port
    if args.port:
        port = args.port
    elif args.debug:
        port = 20201
    else:
        port = 20200

    # Start the server
    print(f"Starting Home Display server on {args.host}:{port}")
    if args.debug:
        print("Running in DEBUG mode")

    app.run(host=args.host, port=port, debug=args.debug, threaded=True)


if __name__ == "__main__":
    main()
