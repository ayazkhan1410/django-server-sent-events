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

## Realtime (django-eventstream)

SSE is handled by [django-eventstream](https://github.com/fanout/django-eventstream).

- `GET /api/realtime/stream/` is the library's stream endpoint (see `config/urls.py`).
- `apps/realtime/channels.py` has `TeamChannelManager`: each logged-in user
  listens on their team channel `admin-<id>` and can't read other teams.
- To send an event, call this from a view:

```python
import django_eventstream

django_eventstream.send_event("admin-101", "profile_created", {"profile_id": 1})
```

Then add the event name to the `events` list in `frontend/src/main.js`.

## Checks

```bash
python manage.py test
flake8                             # max line length 79, see .flake8
```

## Ideas to build next

- Auth (`accounts`): log in with a session cookie, which `EventSource` sends
  automatically, then use the `user:<id>` channel
- `Last-Event-ID` replay after reconnect
- `EVENTSTREAM_REDIS` setting, so events work across several workers
