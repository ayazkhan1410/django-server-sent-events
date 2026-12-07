import json
import uuid

from .managers import manager


def format_sse(data, event=None, id=None):
    """One SSE frame: optional id/event lines, a data line, a blank line."""
    lines = []
    if id:
        lines.append(f"id: {id}")
    if event:
        lines.append(f"event: {event}")
    lines.append(f"data: {json.dumps(data)}")
    return "\n".join(lines) + "\n\n"


def publish(channel, event, data):
    frame = format_sse(data, event=event, id=uuid.uuid4().hex)
    return manager.publish(channel, frame)
