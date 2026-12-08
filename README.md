# Live Team Updates with Django REST Framework and Server-Sent Events

A small project for learning how a Django backend can **push** updates to the
browser the moment something changes, with no page refresh and no polling.

When someone on your team adds, edits or deletes a profile, everyone else on
that team sees it straight away. People on other teams see nothing.

## The idea in one picture

```
 Browser A (Admin)                 Django backend                 Browser B (team member)
 ─────────────────                 ──────────────                 ───────────────────────
 POST /api/profiles/  ───────────▶  save the profile
                                    send_event("admin-101",
                                      "profile_created", {...})
                                            │
                                            ▼
          ◀──── SSE: profile_created ───────┴─────── SSE: profile_created ────▶
                (open EventSource)                    (open EventSource)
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
| `apps/realtime/channels.py` | `TeamChannelManager` decides which channel each user listens on. Admin 101 and the users they created all share the channel `admin-101`. |
| `django-eventstream` | The library that runs the SSE endpoint and delivers events (`send_event`). |
| PostgreSQL | Stores everything. It runs in its own container. |

Events the backend sends:

| Event | When |
|-------|------|
| `profile_created` | a profile is added |
| `profile_updated` | a profile is edited |
| `profile_deleted` | a profile is removed |

Events are sent inside `transaction.on_commit(...)`, so the browser is told
only after the data is really in the database.

### Frontend (Vite + plain JavaScript)

The frontend shows the data and **listens** for events.

| File | What it does |
|------|--------------|
| `frontend/src/sse.js` | Opens the `EventSource` and passes each event to the page. |
| `frontend/src/main.js` | The app: sign in, team, profiles, the live event log. When an event arrives, it reloads the profile list. |
| `frontend/src/ribbon.js` | The timeline strip that shows recent events. |
| `frontend/vite.config.js` | Sends `/api/...` requests to the backend at `localhost:8000`. The browser sees one origin, so session cookies and CSRF just work. |

## How a live update travels (step by step)

1. You sign in. Django sets a **session cookie**.
2. You click **Connect**. The browser opens `EventSource("/api/realtime/stream/")`
   and the cookie goes with it.
3. `TeamChannelManager.get_channels_for_request` looks at who you are and
   subscribes you to your team channel, for example `admin-101`. If you are
   not logged in, you get no channel.
4. A teammate creates a profile with `POST /api/profiles/`.
5. The view saves it, then calls
   `send_event("admin-101", "profile_created", {...})`.
6. django-eventstream writes that event to every open connection on
   `admin-101`.
7. Each teammate's `sse.js` receives it, and `main.js` refreshes the list.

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

This starts Postgres, waits until it is healthy, runs migrations and starts
Django at http://localhost:8000. Your code is mounted into the container, so
saving a file reloads the server.

Useful commands:

```bash
docker compose restart backend     # after changing .env, or if reload hangs
docker compose down                # stop everything (the database is kept)
```

Rebuild with `--build` after changing `requirements/requirements.txt`.

Postgres is published on **localhost:5433** (not 5432), so it won't clash
with a Postgres already installed on your machine.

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

## Things to know

- **Reload hangs on "Waiting for connections to close".** An open SSE
  connection keeps uvicorn from reloading. Run
  `docker compose restart backend`.
- **One backend process only.** Events are kept in memory. If you run
  several workers, set `EVENTSTREAM_REDIS` in settings so they share events
  through Redis (`redis` is already in the requirements).

## Ideas to build next

- Replay missed events after a reconnect (`Last-Event-ID`)
- A personal channel per user (`user-<id>`) for private notifications
- Redis, so you can run more than one worker
