import asyncio
import threading
from collections import defaultdict


class ConnectionManager:
    """One asyncio.Queue per open SSE connection, grouped by channel.

    shortcut: in-memory, so it only works with ONE server process.
    Use Redis pub/sub when you run several workers.
    """

    def __init__(self):
        self._subs = defaultdict(set)  # channel -> {(loop, queue)}
        self._lock = threading.Lock()

    def subscribe(self, *channels):
        sub = (asyncio.get_running_loop(), asyncio.Queue(maxsize=100))
        with self._lock:
            for ch in channels:
                self._subs[ch].add(sub)
        return sub

    def unsubscribe(self, sub):
        with self._lock:
            for ch in list(self._subs):
                self._subs[ch].discard(sub)
                if not self._subs[ch]:
                    del self._subs[ch]

    def publish(self, channel, message):
        """Safe from sync views: Django runs those in a worker thread."""
        with self._lock:
            subs = list(self._subs.get(channel, ()))
        for loop, queue in subs:
            loop.call_soon_threadsafe(self._put, queue, message)
        return len(subs)

    @staticmethod
    def _put(queue, message):
        # A stuck client drops messages instead of growing memory forever.
        if not queue.full():
            queue.put_nowait(message)

    def count(self, channel):
        with self._lock:
            return len(self._subs.get(channel, ()))


manager = ConnectionManager()
