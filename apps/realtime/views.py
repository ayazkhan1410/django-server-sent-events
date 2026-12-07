import asyncio

from django.http import StreamingHttpResponse

from .channels import BROADCAST, get_admin_channel, user_channel
from .managers import manager
from .publishers import format_sse

HEARTBEAT_SECONDS = 15


async def stream(request):
    """GET /api/realtime/stream/ - the endpoint EventSource connects to."""
    user = await request.auser()
    channels = [BROADCAST]
    if user.is_authenticated:
        channels.append(user_channel(user.pk))
        try:
            # Admins and their team members share the admin's channel.
            channels.append(get_admin_channel(user))
        except ValueError:
            pass  # a user with no admin: broadcast + own channel only

    async def events():
        sub = manager.subscribe(*channels)
        _, queue = sub
        try:
            # How long the browser waits before it reconnects.
            yield "retry: 3000\n\n"
            yield format_sse({"channels": channels}, event="connected")
            while True:
                try:
                    yield await asyncio.wait_for(
                        queue.get(), timeout=HEARTBEAT_SECONDS
                    )
                except TimeoutError:
                    # A comment line keeps proxies from closing idle streams.
                    yield ": ping\n\n"
        finally:
            # Runs when the client disconnects (Django cancels the generator).
            manager.unsubscribe(sub)

    response = StreamingHttpResponse(
        events(), content_type="text/event-stream"
    )
    response["Cache-Control"] = "no-cache"
    response["X-Accel-Buffering"] = "no"  # stop nginx buffering the stream
    return response
