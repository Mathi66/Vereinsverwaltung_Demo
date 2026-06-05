# Vereinsverwaltung MVP

Single-container MVP for a sport club administration platform.

The app is expected at `app/server.py`, runs on port `8080`, and stores persistent data in `/data` inside the container.

## Features

- Member master data with section assignments
- Sections for Tennis, Schwimmen, and Leichtathletik
- Calendar and event management
- Event updates and deletions automatically create newsletter news
- Newsletter page and management for club news
- Newsletter create, delete, and round-mail logging for all members or selected sections
- Newsletter sending asks for confirmation and colors the send button by selected section
- Seed data with 50 pseudo members, section memberships, events, and 10 newsletter entries

## Start

```sh
docker compose up --build -d
```

Open:

```text
http://localhost:18080
```

## Healthcheck

```sh
curl http://localhost:18080/health
```

Docker also runs the healthcheck internally against `http://127.0.0.1:8080/health`.

## Logs

```sh
docker compose logs -f vereinsverwaltung
```

## Stop

```sh
docker compose down
```

Persistent data remains in the named Docker volume `vereinsverwaltung_data`.

To remove the persistent MVP data as well:

```sh
docker compose down -v
```

## Helper Scripts

```sh
scripts/start.sh
scripts/healthcheck.sh
scripts/stop.sh
```

## Runtime Contract

- No runtime dependency is required beyond the Python base image.
- The app must bind to `0.0.0.0:8080`.
- The app should read `DATA_DIR` and default to `/data`.
- The app should expose `GET /health`.
- The host port is mapped to `18080` to avoid collisions with other local apps.
