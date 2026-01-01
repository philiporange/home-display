#!/usr/bin/env python3
"""
Trigger a reload of the home display.

Usage: python -m home_display.cli.reload
"""

import requests

ENDPOINT = "http://home.lan:20200/events/reload"


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]

    requests.post(ENDPOINT, json={})
