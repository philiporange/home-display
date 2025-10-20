#!/usr/bin/env python3
"""
Home Display Server - Flask-based web server for home camera display system.

This server provides a web interface for displaying multiple camera feeds on a home display.
It implements Server-Sent Events (SSE) for real-time communication, allowing external scripts
to send alerts, logs, and show notifications to the display. It also serves news headlines
and manages camera stream switching between single and multi-camera views.

The server stores messages in memory with channel-based routing and automatic pruning.
Static files (HTML, CSS, JS) are served from the static/ directory.
"""

import logging
import threading
import time
import urllib.request
import json
import random
import os

from flask import Flask, request, Response, jsonify
import requests


DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MIME_MAP = {
    'js': 'text/javascript',
    'css': 'text/css',
    'jpg': 'image/jpeg',
}

HEADLINES_PATH = "/tmp/headlines.json"


logging.basicConfig(level=logging.DEBUG)

messages_store = {}
channel_last_changed = {}
channel_last_changed['_any'] = 0

app = Flask(__name__)


def list_messages(channel=None, max_age=60000000, since=None):
    global messages_store
    msgs = []

    t = utime()
    if not since:
        since = t - max_age

    for _channel, messages in messages_store.items():
        if not channel or channel == _channel:
            for message in messages:
                if message['_t'] > since:
                    if not channel:
                        message['_channel'] = _channel

                    msgs += [ message ]

    return msgs

def add_message(channel, msg):
    global messages_store

    msg['_t'] = utime()
    if channel not in messages_store:
        messages_store[channel] = []

    messages_store[channel] += [msg]

    t = utime()
    channel_last_changed['_any'] = t
    channel_last_changed[channel] = t

def prune_messages(channel=None, max_age=3600000000, since=None):
    global messages_store

    t = utime()
    if not since:
        since = t - max_age

    for _channel, messages in messages_store:
        if channel and channel != _channel:
            continue

        i = 0
        for _i, message in enumerate(messages):
            if message['_t'] < since:
                i = _i
            else:
                break

        messages_store[_channel] = messages_store[i:]

def utime():
    return int(time.time() * 1e6)

def get_event(channel=None):
    t = utime()
    last_msg_t = utime()
    count = 0

    while True:
        count += 1

        sent = False
        msgs = list_messages(channel=channel, since=last_msg_t)
        for msg in msgs:
            sent = True
            last_msg_t = msg['_t']

            yield(event(msg))

        if not sent:
            yield(event({'ticks': count}))

        wait_for = 15 * random.random()
        wait(wait_for, channel=channel)

def event(o):
    return 'data: ' + json.dumps(o) + '\n\n'

def wait(timeout=1, channel=None):
    last_changed_key = '_any'

    if channel and channel in channel_last_changed:
        last_changed_key = channel

    end = time.time() + timeout
    last_changed = channel_last_changed[last_changed_key]

    while time.time() < end:
        if channel_last_changed[last_changed_key] != last_changed:
            return

        time.sleep(0.05)

def events(channel=None):
    global msgs

    if request.method == 'GET':
        return Response(get_event(channel), mimetype='text/event-stream')

    elif request.method == 'POST':
        msg = request.json

        add_message(channel=channel, msg=msg)
        return jsonify({'result': 'success'})


@app.route('/')
def index():
    path = os.path.join(DIR, 'static', 'index.html')
    with open(path, 'r') as fp:
        content = fp.read()

    return content

@app.route('/<path:path>')
def root_file(path):
    ext = path.split('.')[-1]
    mime = MIME_MAP.get(ext, 'text/plain')

    path = os.path.join(DIR, 'static', path)
    with open(path, 'r') as fp:
        content = fp.read()

    return Response(content, mimetype=mime)

@app.route('/news')
def news():
    if not os.path.exists(HEADLINES_PATH):
        return jsonify([])
    
    headline_stories = []
    with open(HEADLINES_PATH, 'r') as fp:
        headline_stories = json.load(fp)
    
    ticker_stories = []
    for story in headline_stories:
        ticker_story = {
            'text': story['summary'],
            'type': 'headline',
        }
        
        #ticker_story['type'] = 'breaking'

        ticker_stories.append(ticker_story)

    return jsonify(ticker_stories)

@app.route('/events', methods=['GET'])
def route_events():
    return events()

@app.route('/events/<channel>', methods=['GET', 'POST'])
def route_events_with_channel(channel=None):
    return events(channel)


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]

    port = 20200
    debug = False

    if '--debug' in args:
        debug = True
        port = 20201

    app.run(host='0.0.0.0', port=port, debug=debug, threaded=True)

