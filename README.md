# Django SSE Lab

Boilerplate for learning **Server-Sent Events (SSE)** with Django 5.2 LTS
(ASGI) + Django REST Framework, and a small Vite frontend.

`accounts` and `profiles` are empty app skeletons: add your own models,
serializers and views. `realtime` has the SSE plumbing ready.

## Run it

```bash
docker compose up -d db            # Postgres 17 on localhost:5433
source .venv/bin/activate          # everything is installed
python manage.py migrate
uvicorn config.asgi:application --reload --port 8000
```

In a second terminal:

```bash
cd frontend && npm run dev         # http://localhost:5173
```

Click **Connect**: you'll see a `connected` event, then a `: ping` comment
every 15 s (visible with curl: `curl -N localhost:8000/api/realtime/stream/`).

> Use `uvicorn`, not `manage.py runserver`. Runserver is WSGI, so every open
> stream ties up a thread.

Settings are in `config/settings.py` and read `.env` (including the
`POSTGRES_*` connection values). Port 5433 avoids clashing with a Postgres
already installed on 5432. To run everything in Docker instead:
`docker compose up --build`.

## The realtime app

| File | What it does |
|---|---|
| `views.py` | `GET /api/realtime/stream/`: async streaming response, heartbeat, cleanup on disconnect |
| `publishers.py` | `format_sse()` (the wire format) and `publish(channel, event, data)` |
| `managers.py` | Fans each message out to every open connection on a channel |
| `channels.py` | Channel names: `broadcast`, and `user:<id>` for logged-in users |

To push an event, call this from any of your views:

```python
from apps.realtime.channels import BROADCAST
from apps.realtime.publishers import publish

publish(BROADCAST, "something.happened", {"hello": "world"})
```

Then add `"something.happened"` to the `events` list in `frontend/src/main.js`.

Note: `publish` only reaches streams in the same server process, so calling
it from `manage.py shell` won't reach the browser.

## Checks

```bash
python manage.py test
flake8                             # max line length 79, see .flake8
```

## Ideas to build next

- Auth (`accounts`): log in with a session cookie, which `EventSource` sends
  automatically, then use the `user:<id>` channel
- `Last-Event-ID` replay after reconnect
- Redis pub/sub in place of the in-memory manager, for several workers
