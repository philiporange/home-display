"""
Minimal regression tests for the Flask server routes.
"""

from pathlib import Path
import sys


PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from home_display import server
from home_display.server import app


def test_index_returns_html():
    client = app.test_client()
    response = client.get("/")
    assert response.status_code == 200
    assert b"Home Display" in response.data


def test_news_returns_json():
    client = app.test_client()
    response = client.get("/news")
    assert response.status_code == 200
    assert response.content_type.startswith("application/json")


def test_events_returns_event_stream():
    client = app.test_client()
    response = client.get("/events")
    assert response.status_code == 200
    assert "text/event-stream" in response.content_type


def test_motion_events_are_stored_on_motion_channel():
    client = app.test_client()
    server.messages_store.clear()
    server.channel_last_changed.clear()
    server.channel_last_changed["_any"] = 0

    response = client.post(
        "/events/motion",
        json={"stream_id": "1", "stream": "http://home.lan:20100/stream/1"},
    )

    assert response.status_code == 200
    messages = server.list_messages(channel="motion")
    assert len(messages) == 1
    assert messages[0]["stream_id"] == "1"
