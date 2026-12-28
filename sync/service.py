"""Ladi library API. Nginx terminates TLS and limits requests on /ladi/."""
import hashlib
import http.client
import json
import logging
import os
from pathlib import Path
import re
import secrets
import shutil
import sqlite3
import time
import urllib.parse
import uuid
from contextlib import closing
from http import HTTPStatus

ROOT = Path(os.environ.get("STATE_DIRECTORY", "/var/lib/ladi"))
DATABASE = ROOT / "library.sqlite3"
CLIENT_ID = os.environ.get("YANDEX_CLIENT_ID", "").strip()
ORIGIN = "https://albert-tech.github.io"
REDIRECT = ORIGIN + "/ladi/"
MIB = 1024 * 1024
MAX_LIBRARY = 8 * MIB
MAX_TOTAL = 512 * MIB
MIN_FREE = 5 * 1024 * MIB
SESSION_TTL = 30 * 86400
UUID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")
ID = re.compile(r"[a-zA-Z0-9-]{1,60}")


class Failure(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code


def initialize():
    with closing(sqlite3.connect(DATABASE)) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS library (
                id TEXT PRIMARY KEY, owner TEXT UNIQUE NOT NULL,
                etag TEXT NOT NULL, data BLOB NOT NULL
            );
            CREATE TABLE IF NOT EXISTS session (
                digest BLOB PRIMARY KEY, library_id TEXT NOT NULL, expires INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS session_expiry ON session(expires);
        """)


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def request_yandex(host, path, headers, body=None):
    # Direct HTTPS only. Never follow redirects with credentials or log responses.
    try:
        with closing(http.client.HTTPSConnection(host, timeout=7)) as connection:
            connection.request("POST" if body else "GET", path, body=body, headers=headers)
            response = connection.getresponse()
            if response.status in (400, 401, 403):
                raise Failure(401, "yandex_denied")
            if response.status != 200:
                raise Failure(502, "yandex_unavailable")
            data = json.loads(response.read(65536))
            if not isinstance(data, dict):
                raise Failure(502, "yandex_invalid")
            return data
    except (OSError, http.client.HTTPException, ValueError):
        raise Failure(502, "yandex_unavailable") from None


def identity(body):
    if not CLIENT_ID:
        raise Failure(503, "not_configured")
    code, verifier = body.get("code"), body.get("verifier")
    if not isinstance(code, str) or not re.fullmatch(r"[a-zA-Z0-9_~-]{1,256}", code):
        raise Failure(400, "bad_code")
    if not isinstance(verifier, str) or not re.fullmatch(r"[a-zA-Z0-9_~-]{43,128}", verifier):
        raise Failure(400, "bad_verifier")
    form = urllib.parse.urlencode(dict(grant_type="authorization_code", client_id=CLIENT_ID,
                                      code=code, code_verifier=verifier))
    token = request_yandex("oauth.yandex.ru", "/token",
                           {"Content-Type": "application/x-www-form-urlencoded"}, form).get("access_token")
    if not isinstance(token, str) or not token:
        raise Failure(401, "yandex_denied")
    profile = request_yandex("login.yandex.ru", "/info?format=json", {"Authorization": "OAuth " + token})
    subject = profile.get("psuid")
    if profile.get("client_id") != CLIENT_ID or not isinstance(subject, str) or not 1 <= len(subject) <= 256:
        raise Failure(401, "yandex_identity")
    email = profile.get("default_email")
    # Only the app-specific ID is used to link devices. Email is a display label.
    return subject, email if isinstance(email, str) and len(email) <= 254 else "Яндекс ID"


def digest(value):
    return hashlib.sha256(value.encode("ascii")).digest()


def create_session(db, body):
    owner, label = identity(body)
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    db.execute("BEGIN IMMEDIATE")
    db.execute("DELETE FROM session WHERE expires<=?", (now,))
    row = db.execute("SELECT id FROM library WHERE owner=?", (owner,)).fetchone()
    if row:
        lid = row[0]
    else:
        if shutil.disk_usage(ROOT).free < MIN_FREE or db.execute("SELECT count(*) FROM library").fetchone()[0] >= 10000:
            raise Failure(507, "quota")
        lid = str(uuid.uuid4())
        db.execute("INSERT INTO library VALUES (?, ?, ?, ?)", (
            lid, owner, secrets.token_hex(16), encoded({"format": 1, "id": lid, "entries": []})))
    db.execute("INSERT INTO session VALUES (?,?,?)", (digest(token), lid, now + SESSION_TTL))
    db.commit()
    return encoded({"id": lid, "token": token, "label": label})


def authorized(db, env):
    auth = re.fullmatch(r"Bearer ([a-zA-Z0-9_-]{43})", env.get("HTTP_AUTHORIZATION", ""))
    if not auth:
        raise Failure(401, "login_required")
    key = digest(auth[1])
    row = db.execute("SELECT library_id FROM session WHERE digest=? AND expires>?",
                     (key, int(time.time()))).fetchone()
    if not row:
        raise Failure(401, "session_expired")
    return row[0], key


def body(env, limit):
    if env.get("CONTENT_TYPE", "").split(";")[0] != "application/json":
        raise Failure(415, "json_required")
    try:
        length = int(env.get("CONTENT_LENGTH") or "0")
        if not 0 < length <= limit:
            raise Failure(413, "size")
        raw = env["wsgi.input"].read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError()
        return data
    except (ValueError, RecursionError):
        raise Failure(400, "bad_json") from None


def check_library(data, lid):
    entries = data.get("entries")
    if data.get("format") != 1 or data.get("id") != lid or not isinstance(entries, list) or len(entries) > 40000:
        raise Failure(422, "invalid_library")
    seen = set()
    for item in entries:
        if not isinstance(item, dict) or set(item) != {"id", "rev", "song"}:
            raise Failure(422, "invalid_entry")
        sid, rev, song = item["id"], item["rev"], item["song"]
        if not isinstance(sid, str) or not ID.fullmatch(sid) or sid in seen or not isinstance(rev, str) or not UUID.fullmatch(rev):
            raise Failure(422, "invalid_id")
        seen.add(sid)
        if song is not None and (not isinstance(song, dict) or song.get("id") != sid or
                                 not all(isinstance(song.get(k), str) for k in ("body", "title", "artist", "key")) or
                                 {"audioName", "audioType", "audio", "token"}.intersection(song)):
            raise Failure(422, "invalid_song")
    try:
        raw = encoded({"format": 1, "id": lid, "entries": entries})
    except (ValueError, RecursionError):
        raise Failure(422, "bad_data") from None
    if len(raw) > MAX_LIBRARY:
        raise Failure(413, "size")
    return raw


def route(env):
    path, method = env["PATH_INFO"], env["REQUEST_METHOD"]
    origin = env.get("HTTP_ORIGIN")
    if path == "/health" and method == "GET":
        with closing(sqlite3.connect(DATABASE)) as db:
            db.execute("SELECT id FROM library LIMIT 1").fetchone()
        return 200, encoded({"storage": "ok", "yandex": bool(CLIENT_ID)}), {}
    if origin != ORIGIN:
        raise Failure(403, "origin")
    if method == "OPTIONS":
        return 204, b"", {"Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
                          "Access-Control-Allow-Headers": "Authorization, Content-Type, If-Match, If-None-Match",
                          "Access-Control-Max-Age": "600"}
    if (path, method) == ("/config", "GET"):
        if not CLIENT_ID:
            raise Failure(503, "not_configured")
        return 200, encoded({"clientId": CLIENT_ID, "redirect": REDIRECT}), {}
    with closing(sqlite3.connect(DATABASE, timeout=6)) as db:
        if (path, method) == ("/session", "POST"):
            return 201, create_session(db, body(env, 2048)), {}
        lid, key = authorized(db, env)
        if (path, method) == ("/session", "DELETE"):
            db.execute("DELETE FROM session WHERE digest=?", (key,))
            db.commit()
            return 204, b"", {}
        if path != "/library" or method not in ("GET", "PUT"):
            raise Failure(404, "not_found")
        if method == "GET":
            tag, raw = db.execute("SELECT etag, data FROM library WHERE id=?", (lid,)).fetchone()
            tags = {"ETag": '"' + tag + '"'}
            if env.get("HTTP_IF_NONE_MATCH") == tags["ETag"]:
                return 304, b"", tags
            return 200, raw, tags
        raw = check_library(body(env, MAX_LIBRARY), lid)
        if shutil.disk_usage(ROOT).free < MIN_FREE:
            raise Failure(507, "quota")
        db.execute("BEGIN IMMEDIATE")
        tag, size = db.execute("SELECT etag,length(data) FROM library WHERE id=?", (lid,)).fetchone()
        if env.get("HTTP_IF_MATCH") != '"' + tag + '"':
            raise Failure(412, "newer_version")
        total = db.execute("SELECT sum(length(data)) FROM library").fetchone()[0]
        if total - size + len(raw) > MAX_TOTAL:
            raise Failure(507, "quota")
        tag = secrets.token_hex(16)
        db.execute("UPDATE library SET etag=?, data=? WHERE id=?", (tag, raw, lid))
        db.commit()
        return 204, b"", {"ETag": '"' + tag + '"'}


def application(env, respond):
    headers = {"Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8",
               "X-Content-Type-Options": "nosniff", "Vary": "Origin"}
    if env.get("HTTP_ORIGIN") == ORIGIN:
        headers.update({"Access-Control-Allow-Origin": ORIGIN, "Access-Control-Expose-Headers": "ETag"})
    try:
        status, content, extra = route(env)
        headers.update(extra)
    except Failure as err:
        status, content = err.status, encoded({"error": err.code})
    except Exception as err:
        logging.error("API failure: %s", type(err).__name__)
        status, content = 503, encoded({"error": "temporarily_unavailable"})
    respond(f"{status} {HTTPStatus(status).phrase}", list(headers.items()))
    return [content]


if __name__ == "__main__":
    from waitress import serve
    initialize()
    serve(application, host="127.0.0.1", port=18439, threads=2, connection_limit=32,
          max_request_body_size=MAX_LIBRARY + 1, channel_timeout=35, expose_tracebacks=False)
