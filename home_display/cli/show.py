#!/usr/bin/env python3
"""
Show a specific camera stream on the home display.

Usage: python -m home_display.cli.show <stream_id>
"""

import requests

ENDPOINT = "http://10.0.0.10:12345/events/show"


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]

    if len(args) != 1:
        print('Usage: ')
        exit()

    stream = args[0]

    msg = {
        'stream': stream,
    }

    requests.post(ENDPOINT, json=msg)
