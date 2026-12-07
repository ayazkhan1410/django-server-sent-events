# Django SSE Lab

Boilerplate for learning **Server-Sent Events (SSE)** with Django 5.2 LTS
(ASGI) + Django REST Framework, and a small Vite frontend.

`accounts` and `profiles` are empty app skeletons: add your own models,
serializers and views. `realtime` has the SSE plumbing ready.

## Run it

Backend + Postgres run in Docker. The backend waits for the db to be healthy,
applies migrations, then starts with auto-reload (your code is mounted in).

```bash
docker compose up -d --build       # start db + backend (http://localhost:8000)
docker compose logs -f backend     # follow backend logs
docker compose restart backend     # restart (e.g. after changing .env)
docker compose down                # stop everything (db data is kept)
```

Rebuild with `--build` after changing `requirements/`.

Frontend, in a second terminal:

```bash
cd frontend && npm run dev         # http://localhost:5173
```

Click **Connect**: you'll see a `connected` event, then a `: ping` comment
every 15 s (visible with curl: `curl -N localhost:8000/api/realtime/stream/`).

Settings are in `config/settings.py` and read `.env`. Postgres is exposed on
localhost:5433 (not 5432) so it won't clash with a local install.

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
