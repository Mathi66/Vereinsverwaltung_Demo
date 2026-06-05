#!/usr/bin/env python3
import json
import os
import random
import sqlite3
import urllib.parse
import uuid
from datetime import datetime, timedelta, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
DATA_DIR = Path(os.environ.get("DATA_DIR", ROOT / "data"))
DB_PATH = DATA_DIR / "verein.db"
PORT = int(os.environ.get("PORT", "8080"))


SECTION_SEED = [
    ("tennis", "Tennis", "#2563eb"),
    ("schwimmen", "Schwimmen", "#0891b2"),
    ("leichtathletik", "Leichtathletik", "#16a34a"),
]

FIRST_NAMES = [
    "Anna", "Ben", "Clara", "David", "Elena", "Finn", "Greta", "Hannes",
    "Isabel", "Jonas", "Klara", "Lena", "Mara", "Nico", "Olivia", "Paul",
    "Rosa", "Simon", "Theresa", "Uwe", "Vera", "Willi", "Yara", "Zoe",
]

LAST_NAMES = [
    "Becker", "Fischer", "Hoffmann", "Keller", "Krueger", "Lange", "Lehmann",
    "Meyer", "Neumann", "Richter", "Schmidt", "Schneider", "Schulz",
    "Weber", "Wagner", "Wolf", "Zimmermann",
]

STREETS = [
    "Ahornweg", "Bachstrasse", "Birkenallee", "Feldweg", "Gartenstrasse",
    "Jahnplatz", "Lindenweg", "Parkstrasse", "Ringstrasse", "Schulweg",
]

EVENT_TITLES = {
    "tennis": ["Mannschaftstraining", "Jugendtraining", "Clubturnier", "Doppelabend"],
    "schwimmen": ["Techniktraining", "Wettkampfvorbereitung", "Bahnenbelegung", "Anfaengerkurs"],
    "leichtathletik": ["Lauftraining", "Sprungtraining", "Stadiontraining", "Kindertraining"],
}


def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def row_to_dict(row):
    return {key: row[key] for key in row.keys()}


def init_db():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sections (
                id TEXT PRIMARY KEY,
                slug TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                color TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS members (
                id TEXT PRIMARY KEY,
                member_number TEXT NOT NULL UNIQUE,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                birth_date TEXT NOT NULL,
                status TEXT NOT NULL CHECK(status IN ('active', 'passive', 'left')),
                joined_at TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                street TEXT NOT NULL,
                postal_code TEXT NOT NULL,
                city TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS member_sections (
                member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
                section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
                joined_at TEXT NOT NULL,
                role_in_section TEXT NOT NULL DEFAULT 'Mitglied',
                PRIMARY KEY (member_id, section_id)
            );

            CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY,
                section_id TEXT REFERENCES sections(id) ON DELETE SET NULL,
                title TEXT NOT NULL,
                starts_at TEXT NOT NULL,
                ends_at TEXT NOT NULL,
                location TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_log (
                id TEXT PRIMARY KEY,
                entity_type TEXT NOT NULL,
                entity_id TEXT NOT NULL,
                action TEXT NOT NULL,
                detail TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        seed_if_needed(conn)


def seed_if_needed(conn):
    count = conn.execute("SELECT COUNT(*) AS c FROM members").fetchone()["c"]
    if count:
        return

    random.seed(20260605)
    section_ids = {}
    for slug, name, color in SECTION_SEED:
        section_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"section-{slug}"))
        section_ids[slug] = section_id
        conn.execute(
            "INSERT INTO sections (id, slug, name, color, active) VALUES (?, ?, ?, ?, 1)",
            (section_id, slug, name, color),
        )

    base_join = datetime(2016, 1, 1)
    section_slugs = list(section_ids.keys())
    for index in range(1, 51):
        first = FIRST_NAMES[(index * 7) % len(FIRST_NAMES)]
        last = LAST_NAMES[(index * 5) % len(LAST_NAMES)]
        member_id = str(uuid.uuid4())
        birth_year = random.randint(1960, 2017)
        birth_date = datetime(birth_year, random.randint(1, 12), random.randint(1, 26)).date().isoformat()
        joined = (base_join + timedelta(days=random.randint(0, 3200))).date().isoformat()
        status = "active" if index <= 43 else ("passive" if index <= 47 else "left")
        city = random.choice(["Musterstadt", "Vereinsheim", "Sportingen", "Nordstadt"])
        conn.execute(
            """
            INSERT INTO members (
                id, member_number, first_name, last_name, birth_date, status, joined_at,
                email, phone, street, postal_code, city, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                member_id,
                f"MV-{index:04d}",
                first,
                last,
                birth_date,
                status,
                joined,
                f"{first.lower()}.{last.lower()}{index}@example.invalid",
                f"+49 555 {100000 + index:06d}",
                f"{random.choice(STREETS)} {random.randint(1, 120)}",
                str(random.randint(10000, 99999)),
                city,
                "Pseudodatensatz fuer MVP",
                now_iso(),
                now_iso(),
            ),
        )

        memberships = [section_slugs[index % len(section_slugs)]]
        if index % 4 == 0:
            memberships.append(section_slugs[(index + 1) % len(section_slugs)])
        if index % 13 == 0:
            memberships.append(section_slugs[(index + 2) % len(section_slugs)])
        for slug in sorted(set(memberships)):
            role = "Trainer" if index % 17 == 0 else ("Spartenleitung" if index % 23 == 0 else "Mitglied")
            conn.execute(
                """
                INSERT INTO member_sections (member_id, section_id, joined_at, role_in_section)
                VALUES (?, ?, ?, ?)
                """,
                (member_id, section_ids[slug], joined, role),
            )

    start = datetime.now().replace(hour=18, minute=0, second=0, microsecond=0)
    for day_offset in range(0, 45, 3):
        for slug in section_slugs:
            section_id = section_ids[slug]
            starts = start + timedelta(days=day_offset + section_slugs.index(slug), hours=section_slugs.index(slug))
            ends = starts + timedelta(hours=2)
            title = random.choice(EVENT_TITLES[slug])
            conn.execute(
                """
                INSERT INTO events (id, section_id, title, starts_at, ends_at, location, description, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    section_id,
                    title,
                    starts.isoformat(),
                    ends.isoformat(),
                    random.choice(["Sporthalle", "Vereinsanlage", "Stadion", "Schwimmbad", "Tennisplatz"]),
                    "Automatisch erzeugter MVP-Termin",
                    now_iso(),
                ),
            )

    conn.execute(
        """
        INSERT INTO audit_log (id, entity_type, entity_id, action, detail, created_at)
        VALUES (?, 'system', 'seed', 'seed_created', '50 members, sections and events seeded', ?)
        """,
        (str(uuid.uuid4()), now_iso()),
    )


def get_sections(conn):
    rows = conn.execute("SELECT * FROM sections ORDER BY name").fetchall()
    return [row_to_dict(row) for row in rows]


def get_member_sections(conn, member_ids):
    if not member_ids:
        return {}
    placeholders = ",".join("?" for _ in member_ids)
    rows = conn.execute(
        f"""
        SELECT ms.member_id, ms.joined_at, ms.role_in_section, s.id, s.slug, s.name, s.color
        FROM member_sections ms
        JOIN sections s ON s.id = ms.section_id
        WHERE ms.member_id IN ({placeholders})
        ORDER BY s.name
        """,
        member_ids,
    ).fetchall()
    grouped = {member_id: [] for member_id in member_ids}
    for row in rows:
        grouped[row["member_id"]].append(
            {
                "id": row["id"],
                "slug": row["slug"],
                "name": row["name"],
                "color": row["color"],
                "joined_at": row["joined_at"],
                "role_in_section": row["role_in_section"],
            }
        )
    return grouped


def list_members(conn, query):
    filters = []
    params = []
    search = query.get("search", [""])[0].strip()
    section = query.get("section", [""])[0].strip()
    status = query.get("status", [""])[0].strip()

    if search:
        filters.append(
            "(m.first_name LIKE ? OR m.last_name LIKE ? OR m.member_number LIKE ? OR m.email LIKE ?)"
        )
        term = f"%{search}%"
        params.extend([term, term, term, term])
    if status:
        filters.append("m.status = ?")
        params.append(status)
    if section:
        filters.append("EXISTS (SELECT 1 FROM member_sections ms JOIN sections s ON s.id = ms.section_id WHERE ms.member_id = m.id AND s.slug = ?)")
        params.append(section)

    where = "WHERE " + " AND ".join(filters) if filters else ""
    rows = conn.execute(
        f"""
        SELECT m.*
        FROM members m
        {where}
        ORDER BY m.last_name, m.first_name
        LIMIT 200
        """,
        params,
    ).fetchall()
    members = [row_to_dict(row) for row in rows]
    grouped = get_member_sections(conn, [member["id"] for member in members])
    for member in members:
        member["sections"] = grouped.get(member["id"], [])
    return members


def get_member(conn, member_id):
    row = conn.execute("SELECT * FROM members WHERE id = ?", (member_id,)).fetchone()
    if not row:
        return None
    member = row_to_dict(row)
    member["sections"] = get_member_sections(conn, [member_id]).get(member_id, [])
    audit = conn.execute(
        """
        SELECT action, detail, created_at
        FROM audit_log
        WHERE entity_type = 'member' AND entity_id = ?
        ORDER BY created_at DESC
        LIMIT 10
        """,
        (member_id,),
    ).fetchall()
    member["audit"] = [row_to_dict(item) for item in audit]
    return member


def update_member(conn, member_id, payload):
    allowed = ["first_name", "last_name", "email", "phone", "street", "postal_code", "city", "status", "notes"]
    updates = {key: str(payload[key]).strip() for key in allowed if key in payload}
    if not updates:
        return get_member(conn, member_id)
    if "status" in updates and updates["status"] not in {"active", "passive", "left"}:
        raise ValueError("Invalid status")
    updates["updated_at"] = now_iso()
    set_clause = ", ".join(f"{key} = ?" for key in updates)
    params = list(updates.values()) + [member_id]
    conn.execute(f"UPDATE members SET {set_clause} WHERE id = ?", params)
    conn.execute(
        """
        INSERT INTO audit_log (id, entity_type, entity_id, action, detail, created_at)
        VALUES (?, 'member', ?, 'member_updated', ?, ?)
        """,
        (str(uuid.uuid4()), member_id, json.dumps(sorted(updates.keys())), now_iso()),
    )
    return get_member(conn, member_id)


def list_events(conn, query):
    filters = []
    params = []
    section = query.get("section", [""])[0].strip()
    if section:
        filters.append("s.slug = ?")
        params.append(section)
    where = "WHERE " + " AND ".join(filters) if filters else ""
    rows = conn.execute(
        f"""
        SELECT e.*, s.slug AS section_slug, s.name AS section_name, s.color AS section_color
        FROM events e
        LEFT JOIN sections s ON s.id = e.section_id
        {where}
        ORDER BY e.starts_at
        LIMIT 200
        """,
        params,
    ).fetchall()
    return [row_to_dict(row) for row in rows]


def create_event(conn, payload):
    required = ["title", "starts_at", "ends_at", "location"]
    missing = [key for key in required if not str(payload.get(key, "")).strip()]
    if missing:
        raise ValueError(f"Missing fields: {', '.join(missing)}")
    section_id = None
    if payload.get("section_slug"):
        row = conn.execute("SELECT id FROM sections WHERE slug = ?", (payload["section_slug"],)).fetchone()
        if not row:
            raise ValueError("Unknown section")
        section_id = row["id"]
    event_id = str(uuid.uuid4())
    conn.execute(
        """
        INSERT INTO events (id, section_id, title, starts_at, ends_at, location, description, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            event_id,
            section_id,
            str(payload["title"]).strip(),
            str(payload["starts_at"]).strip(),
            str(payload["ends_at"]).strip(),
            str(payload["location"]).strip(),
            str(payload.get("description", "")).strip(),
            now_iso(),
        ),
    )
    return conn.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()


def summary(conn):
    status_rows = conn.execute("SELECT status, COUNT(*) AS count FROM members GROUP BY status").fetchall()
    section_rows = conn.execute(
        """
        SELECT s.slug, s.name, s.color, COUNT(ms.member_id) AS member_count
        FROM sections s
        LEFT JOIN member_sections ms ON ms.section_id = s.id
        GROUP BY s.id
        ORDER BY s.name
        """
    ).fetchall()
    upcoming = conn.execute(
        """
        SELECT e.*, s.name AS section_name, s.slug AS section_slug, s.color AS section_color
        FROM events e
        LEFT JOIN sections s ON s.id = e.section_id
        WHERE e.starts_at >= ?
        ORDER BY e.starts_at
        LIMIT 6
        """,
        (datetime.now().isoformat(),),
    ).fetchall()
    return {
        "members_total": conn.execute("SELECT COUNT(*) AS c FROM members").fetchone()["c"],
        "status_counts": {row["status"]: row["count"] for row in status_rows},
        "sections": [row_to_dict(row) for row in section_rows],
        "upcoming_events": [row_to_dict(row) for row in upcoming],
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"{self.address_string()} - {fmt % args}")

    def send_json(self, payload, status=HTTPStatus.OK):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_error_json(self, status, message):
        self.send_json({"error": message}, status)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length == 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        try:
            if path == "/health":
                self.send_json({"status": "ok"})
                return
            if path.startswith("/api/"):
                with connect() as conn:
                    if path == "/api/summary":
                        self.send_json(summary(conn))
                    elif path == "/api/sections":
                        self.send_json(get_sections(conn))
                    elif path == "/api/members":
                        self.send_json(list_members(conn, query))
                    elif path.startswith("/api/members/"):
                        member = get_member(conn, path.rsplit("/", 1)[-1])
                        self.send_json(member) if member else self.send_error_json(HTTPStatus.NOT_FOUND, "Member not found")
                    elif path == "/api/events":
                        self.send_json(list_events(conn, query))
                    else:
                        self.send_error_json(HTTPStatus.NOT_FOUND, "Endpoint not found")
                return
            self.serve_static(path)
        except Exception as exc:
            self.send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        try:
            if parsed.path == "/api/events":
                with connect() as conn:
                    row = create_event(conn, self.read_json())
                    conn.commit()
                    self.send_json(row_to_dict(row), HTTPStatus.CREATED)
                return
            self.send_error_json(HTTPStatus.NOT_FOUND, "Endpoint not found")
        except ValueError as exc:
            self.send_error_json(HTTPStatus.BAD_REQUEST, str(exc))
        except Exception as exc:
            self.send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))

    def do_PATCH(self):
        parsed = urllib.parse.urlparse(self.path)
        try:
            if parsed.path.startswith("/api/members/"):
                member_id = parsed.path.rsplit("/", 1)[-1]
                with connect() as conn:
                    member = update_member(conn, member_id, self.read_json())
                    conn.commit()
                    self.send_json(member) if member else self.send_error_json(HTTPStatus.NOT_FOUND, "Member not found")
                return
            self.send_error_json(HTTPStatus.NOT_FOUND, "Endpoint not found")
        except ValueError as exc:
            self.send_error_json(HTTPStatus.BAD_REQUEST, str(exc))
        except Exception as exc:
            self.send_error_json(HTTPStatus.INTERNAL_SERVER_ERROR, str(exc))

    def serve_static(self, path):
        target = STATIC_DIR / ("index.html" if path in {"", "/"} else path.lstrip("/"))
        if not target.exists() or not target.is_file():
            target = STATIC_DIR / "index.html"
        content_types = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "text/javascript; charset=utf-8",
            ".svg": "image/svg+xml",
        }
        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_types.get(target.suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"Vereinsverwaltung MVP running on port {PORT}, db={DB_PATH}")
    server.serve_forever()


if __name__ == "__main__":
    main()
