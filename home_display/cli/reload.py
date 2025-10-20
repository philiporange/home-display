#!/usr/bin/env python3

import requests

ENDPOINT = "http://home.lan:20200/events/reload"


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]

    requests.post(ENDPOINT, json={})
