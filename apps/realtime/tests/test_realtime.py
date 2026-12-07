import asyncio

from django.test import SimpleTestCase

from apps.realtime.managers import ConnectionManager
from apps.realtime.publishers import format_sse


class FormatSseTests(SimpleTestCase):
    def test_frame(self):
        self.assertEqual(
            format_sse({"a": 1}, event="x", id="7"),
            'id: 7\nevent: x\ndata: {"a": 1}\n\n',
        )


class ConnectionManagerTests(SimpleTestCase):
    def test_publish_from_another_thread_reaches_subscriber(self):
        async def run():
            m = ConnectionManager()
            sub = m.subscribe("ch")
            # Publish from a thread, like a sync DRF view would.
            await asyncio.to_thread(m.publish, "ch", "hello")
            msg = await asyncio.wait_for(sub[1].get(), 1)
            m.unsubscribe(sub)
            return msg, m.count("ch")

        self.assertEqual(asyncio.run(run()), ("hello", 0))
