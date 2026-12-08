# Live Team Updates with Django REST Framework and Server-Sent Events

A small project for learning how a Django backend can **push** updates to the
browser the moment something changes, with no page refresh and no polling.

When someone on your team adds, edits or deletes a profile, everyone else on
that team sees it straight away. People on other teams see nothing.

## The idea in one picture

```
 Browser A (Admin)          Django backend            Redis           Browser B (team)
 ─────────────────          ──────────────            ─────           ────────────────
 POST /api/profiles/ ─────▶ save the profile
                            send_event("admin-101",
                              "profile_created", {...})
                                    │
                                    ▼
                              publish ──────────────▶ events_channel
                                    │                     │
                                    ▼                     ▼
          ◀──── SSE: profile_created ─┴── worker queues ──┴── SSE: profile_created ────▶
                (open EventSource)                              (open EventSource)
```

### What is Server-Sent Events (SSE)?

Normally the browser asks and the server answers, and then the connection
closes. With SSE the browser opens **one long-lived HTTP connection**
(`/api/realtime/stream/`) and keeps it open. Whenever the server has news, it
writes a small text message down that connection:

```
event: profile_created
data: {"profile_id": 7, "profile_url": "https://x.com/someone", ...}
```

- The data flows one way only, from server to browser. To send data the
  other way, the browser still uses normal API calls.
- The browser has this built in as `EventSource`. If the connection drops,
  it reconnects on its own.
- It is plain HTTP, so cookies, sessions and login work as usual.

## Who does what

### Backend (Django + DRF), in Docker

The backend owns the data and decides **who hears about what**.

| Part | What it does |
|------|--------------|
| `apps/accounts` | Users: sign up, sign in, sign out, `me`. Anyone who signs up becomes an **admin**. An admin can create **users** for their team (`created_by`). |
| `apps/profiles` | Profile API (create, list, update, delete). After each change is saved, it sends an SSE event to the team. |
| `apps/realtime/channels.py` | `TeamChannelManager` decides which channel each user listens on. Admin 101 and the users they created all share the channel `admin-101`. Only **active** members can read it. |
| `django-eventstream` | The library that runs the SSE endpoint and delivers events (`send_event`). |
| PostgreSQL | Stores everything. It also keeps every SSE event for 24 hours (`EVENTSTREAM_STORAGE_CLASS`), so missed events can be replayed. |
| Redis | Carries events between backend workers (`EVENTSTREAM_REDIS`). Needed when more than one process serves SSE. |

Events the backend sends:

| Event | When |
|-------|------|
| `profile_created` | a profile is added |
| `profile_updated` | a profile is edited |
| `profile_deleted` | a profile is removed |

Events are sent inside `transaction.on_commit(...)`, so the browser is told
only after the data is really in the database.

Events django-eventstream sends on its own:

| Event | When |
|-------|------|
| `stream-open` | the connection is ready (empty data) |
| `keep-alive` | every 20 seconds while nothing happens, so proxies don't close the connection |
| `stream-reset` | you were away longer than storage keeps events (24h), so missed events can't be replayed |
| `stream-error` | you are not allowed on the channel, for example `{"condition": "forbidden"}` when an admin removes you |

### Frontend (Vite + plain JavaScript)

The frontend shows the data and **listens** for events.

| File | What it does |
|------|--------------|
| `frontend/src/sse.js` | Opens the `EventSource` and passes each event to the page. |
| `frontend/src/main.js` | The app: sign in, team, profiles, the live event log. When an event arrives, it reloads the profile list. On `stream-reset` it reloads the list; on `stream-error` it closes the connection and shows "disconnected". |
| `frontend/src/ribbon.js` | The timeline strip that shows recent events. |
| `frontend/vite.config.js` | Sends `/api/...` requests to the backend at `localhost:8000`. The browser sees one origin, so session cookies and CSRF just work. It also closes the browser's stream when Django restarts, so `EventSource` reconnects (see "Things to know"). |

## How a live update travels (step by step)

1. You sign in. Django sets a **session cookie**.
2. You click **Connect**. The browser opens `EventSource("/api/realtime/stream/")`
   and the cookie goes with it.
3. `TeamChannelManager.get_channels_for_request` looks at who you are and
   subscribes you to your team channel, for example `admin-101`. If you are
   not logged in, you get no channel.
4. A teammate creates a profile with `POST /api/profiles/`.
5. The view saves it, then calls
   `send_event("admin-101", "profile_created", {...})` inside
   `transaction.on_commit(...)`.
6. With Redis configured, `send_event` publishes that message to Redis
   (`events_channel`). Each backend worker subscribed to Redis receives it.
7. django-eventstream puts the event into every open SSE connection on
   `admin-101`.
8. Each teammate's `sse.js` receives it, and `main.js` refreshes the list.

Every event has an id, for example `id: admin-101:7`. If a teammate's
connection drops, the browser reconnects by itself and sends the last id it
saw (`Last-Event-ID`). The library then replays everything they missed from
Postgres.

## Set up and run

### What you need

- Docker with Docker Compose
- Node.js 20+ and npm

### 1. Environment file

```bash
cp .env.example .env
```

The defaults work for local use. Settings live in `config/settings.py` and
read from `.env`.

### 2. Backend and database (terminal 1)

```bash
docker compose up -d --build
```

```bash
docker compose logs -f backend
```

This starts **Postgres**, **Redis**, and the **backend**. It waits until
Postgres and Redis are healthy, runs migrations, and starts Django at
http://localhost:8000. Your code is mounted into the container, but the
server does **not** auto-reload. After changing Python code, run
`docker compose restart backend`.

Useful commands:

```bash
docker compose restart backend     # after changing Python code or .env
docker compose down                # stop everything (volumes are kept)
```

Rebuild with `--build` after changing `requirements/requirements.txt`.

Postgres is on **localhost:5433** (not 5432). Redis is on **localhost:6379**.

### 3. Frontend (terminal 2)

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173.

### 4. Try it

1. **Sign up** in the browser. You are now an admin with your own team.
2. Add a team member from the app.
3. Open a second browser (or a private window) and sign in as that member.
4. Click **Connect** in both windows.
5. Add a profile in one window and watch it appear in the other.

To see the raw stream from a terminal (you need to be signed in, so this
uses your session cookie):

```bash
curl -N -b "sessionid=<your session id>" localhost:8000/api/realtime/stream/
```

Without a cookie, the stream answers with `No channels specified`.

### Optional: Django admin

```bash
docker compose exec backend python manage.py createsuperuser
```

Then open http://localhost:8000/admin/.

## Sending your own event

From any view:

```python
import django_eventstream
from django.db import transaction

from apps.realtime.channels import TeamChannelManager

channel = TeamChannelManager.get_admin_channel(request.user)
transaction.on_commit(
    lambda: django_eventstream.send_event(channel, "my_event", {"id": 1})
)
```

Then add `"my_event"` to the `events` list in `frontend/src/main.js`. The
browser only hears **named** events that it is listening for.

## Project layout

```
apps/
  accounts/     users, sign up/in/out, team members
  profiles/     profile API + the events it sends
  realtime/     TeamChannelManager (who listens where)
config/         settings.py, urls.py, asgi.py
frontend/       Vite app (src/) and design sketches (concepts/)
requirements/   Python dependencies
Dockerfile, docker-compose.yml, .env
```

## Checks

```bash
docker compose exec backend python manage.py test
```

```bash
flake8                             # max line length 79, see .flake8
```

## Reliability: replay and kicking members

Two features from django-eventstream make the realtime part more robust.
Both use the library's built-in tools; there is no custom code for them.

### 1. Missed events are replayed

`config/settings.py`:

```python
EVENTSTREAM_STORAGE_CLASS = "django_eventstream.storage.DjangoModelStorage"
```

- Each event is saved in Postgres **before** it is sent, and gets an id.
- The library's tables come from `python manage.py migrate`, which the
  Dockerfile runs on every start.
- After a reconnect the browser sends `Last-Event-ID` automatically, and the
  missed events arrive. `sse.js` needs no extra code for this.
- Events older than 24 hours are deleted. A client away for longer gets
  `stream-reset`, and the frontend reloads the profile list.

### 2. Removed members are kicked off the stream

Permissions are checked when a stream **starts**. Without extra work, a
member the admin deactivates or deletes would keep receiving team events on
the connection they already have open.

- `TeamChannelManager.can_read_channel` returns `False` for inactive users.
- `apps/accounts/views.py` calls the library's `channel_permission_changed`
  after an admin edits a member (`put` / `patch`) and before deleting one:

  ```python
  from django_eventstream import channel_permission_changed

  channel = TeamChannelManager.get_admin_channel(user)
  channel_permission_changed(user, channel)
  ```

- The library asks `can_read_channel` again. If the answer is no, the open
  stream gets `stream-error` (`forbidden`) and is closed. The frontend stops
  and shows "disconnected".
- New connections are blocked anyway: Django won't log in an inactive user.

**Why the backend runs one worker.** The kick only reaches streams in the
same process; Redis carries events, not kicks. The Dockerfile runs
`uvicorn --workers 1`. One async worker can hold many SSE connections, so
that's plenty here. With several workers, the kick needs Pushpin (GRIP).

### Try it

1. Sign in as a member in one browser and click **Connect**.
2. As the admin in another browser, deactivate or delete that member.
3. The member's window switches to "disconnected" at once.

## Redis (already set up in this project)

Redis is how events leave one backend process and reach every worker that
has open SSE connections. You do **not** write Redis code in your views —
`django_eventstream.send_event(...)` does that when `EVENTSTREAM_REDIS` is set.

### What we needed to do (checklist)

These steps are already done in this repo. Use the list to understand or to
recreate them in another project.

1. **Install the Python package**
   - Add `redis` to `requirements/requirements.txt`
   - Rebuild the backend image so the package is inside the container:
     `docker compose up -d --build backend`

2. **Run Redis in Docker Compose**
   - Add a `redis` service (`redis:7-alpine`) in `docker-compose.yml`
   - Publish port `6379`, add a healthcheck (`redis-cli ping`)
   - Make `backend` `depends_on` Redis (healthy)
   - Pass `REDIS_HOST=redis` and `REDIS_PORT=6379` into the backend service
     (inside Compose the hostname is the service name `redis`)

3. **Local env vars for host machine**
   - In `.env` (for tools running on your laptop, not in Compose):

     ```
     REDIS_HOST=localhost
     REDIS_PORT=6379
     REDIS_DB=0
     ```

4. **Point django-eventstream at Redis**
   - In `config/settings.py`:

     ```python
     EVENTSTREAM_REDIS = {
         "host": os.environ.get("REDIS_HOST", "localhost"),
         "port": int(os.environ.get("REDIS_PORT", "6379")),
         "db": int(os.environ.get("REDIS_DB", "0")),
     }
     ```

5. **Keep publishing the same way in views**
   - Still call `django_eventstream.send_event(channel, event_name, data)`
     inside `transaction.on_commit(...)`
   - No custom Redis client is required for normal SSE delivery

6. **Keep the stream URL on django-eventstream**
   - `path("api/realtime/stream/", include(django_eventstream.urls))`
   - Frontend: `new EventSource("/api/realtime/stream/")`

### Confirm Redis is working

```bash
# 1) Redis container answers
docker compose exec redis redis-cli ping
# expect: PONG

# 2) Backend can connect with EVENTSTREAM_REDIS
docker compose exec backend python -c "
import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
import django
django.setup()
from django.conf import settings
import redis
print(redis.Redis(**settings.EVENTSTREAM_REDIS).ping())
print(settings.EVENTSTREAM_REDIS)
"
# expect: True and host=redis (inside Docker)

# 3) Watch live publishes while you create/update/delete a profile in the UI
docker compose exec redis redis-cli SUBSCRIBE events_channel
# expect: JSON messages when send_event runs
```

### When Redis matters

| Setup | What happens |
|-------|--------------|
| One uvicorn process (this Dockerfile today) | Redis still works; you may not notice a difference vs in-memory. |
| Several workers / several backend containers | Redis is required so worker A's `send_event` reaches SSE clients on worker B. The kick (`channel_permission_changed`) would also need Pushpin, see above. |

### Mental model

```
PostgreSQL          stores the profile
on_commit           waits until the save really succeeded
send_event          saves the event (24h, for replay) and publishes it
Redis               distributes the event across workers
django-eventstream  fills each open SSE connection
EventSource         receives the event in the browser
```

## Things to know

- **No auto-reload.** After changing Python code, run
  `docker compose restart backend`. Open SSE connections are closed and
  browsers reconnect by themselves, replaying what they missed.
- **The Vite proxy closes dead streams.** When Django restarts, the proxy
  used to keep the browser's side of the stream open. The page kept saying
  "Connected" but received nothing until you refreshed. `vite.config.js` now
  ends the browser's stream when Django's side breaks:

  ```js
  configure: (proxy) => {
    proxy.on("proxyRes", (proxyRes, req, res) => {
      proxyRes.on("close", () => {
        if (!proxyRes.complete) res.end();
      });
    });
  },
  ```

  `EventSource` sees the stream end, reconnects within a few seconds and
  replays missed events. This only affects local development; in production
  a proxy like nginx closes the connection itself.
- **One worker on purpose.** See "Why the backend runs one worker" above.
- **Redis is configured.** With `EVENTSTREAM_REDIS` set, `send_event` goes
  through Redis. That prepares you for more than one worker later.

## Ideas to build next

- A personal channel per user (`user-<id>`) for private notifications
- Pushpin (GRIP), so you can run several workers and still kick members
