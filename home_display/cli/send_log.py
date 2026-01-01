#!/usr/bin/env python3
"""
Send a log message to the home display.

Usage: python -m home_display.cli.send_log <text> <color>
"""

import requests

ENDPOINT = "http://home.lan:20200/events/log"


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]

    if len(args) != 2:
        exit()

    text = args[0]
    color = args[1]

    msg = {
        'text': text,
        'color': color,
    }

    requests.post(ENDPOINT, json=msg)
