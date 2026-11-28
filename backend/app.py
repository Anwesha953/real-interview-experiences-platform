"""InterviewVault backend: a small Flask + SQLite API for anonymous interview experiences."""

import os
import shutil
import sqlite3
import time
from collections import defaultdict, deque

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(BASE_DIR, "..", "frontend")

# The live database is kept OUTSIDE the git repo so a `git pull` can never
# overwrite real posts. On first start it is seeded from the old in-repo file.
LEGACY_DB = os.path.join(BASE_DIR, "interview_platform.db")
DB_PATH = os.environ.get(
    "INTERVIEWVAULT_DB",
    os.path.join(os.path.expanduser("~"), "interviewvault_data", "interview_platform.db"),
)

ALLOWED_ORIGINS = [
    "https://interviewvault-sigma.vercel.app",
    "http://localhost:5000",
    "http://127.0.0.1:5000",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
]

# Field limits (characters)
LIMITS = {
    "company": 80,
    "role": 80,
    "question1": 1000,
    "answer": 2000,
    "reaction": 1000,
    "topic": 40,
    "level": 40,
}
REQUIRED = ("company", "role", "question1")

# Simple in-memory rate limit: max posts per IP per window
RATE_LIMIT = 5
RATE_WINDOW_SECONDS = 600
_recent_posts = defaultdict(deque)

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 32 * 1024  # 32 KB per request is plenty
CORS(app, resources={r"/*": {"origins": ALLOWED_ORIGINS}})


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create the database (seeding from the legacy file) and add any missing columns."""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    if not os.path.exists(DB_PATH) and os.path.exists(LEGACY_DB):
        shutil.copyfile(LEGACY_DB, DB_PATH)

    conn = get_db()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS posts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            company TEXT NOT NULL,
            role TEXT NOT NULL,
            question1 TEXT NOT NULL,
            question2 TEXT,
            question3 TEXT,
            answer TEXT,
            reaction TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(posts)")}
    for column in ("topic", "level"):
        if column not in existing:
            conn.execute(f"ALTER TABLE posts ADD COLUMN {column} TEXT")
    if "created_at" not in existing:
        conn.execute("ALTER TABLE posts ADD COLUMN created_at TIMESTAMP")
    conn.commit()
    conn.close()


def clean(value, limit):
    if value is None:
        return ""
    value = " ".join(str(value).split()) if limit <= 80 else str(value).strip()
    return value[:limit]


def client_ip():
    forwarded = request.headers.get("X-Forwarded-For", "")
    return forwarded.split(",")[0].strip() or request.remote_addr or "unknown"


def rate_limited(ip):
    now = time.time()
    window = _recent_posts[ip]
    while window and now - window[0] > RATE_WINDOW_SECONDS:
        window.popleft()
    if len(window) >= RATE_LIMIT:
        return True
    window.append(now)
    return False


def row_to_post(row):
    return {
        "id": row["id"],
        "company": row["company"],
        "role": row["role"],
        "question1": row["question1"],
        "answer": row["answer"] or "",
        "reaction": row["reaction"] or "",
        "topic": row["topic"] or "",
        "level": row["level"] or "",
        # SQLite CURRENT_TIMESTAMP is UTC; mark it so browsers parse it correctly
        "created_at": (row["created_at"].replace(" ", "T") + "Z") if row["created_at"] else None,
    }


@app.route("/")
def home():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/health")
def health():
    return jsonify({"status": "ok", "message": "InterviewVault backend is working"})


@app.route("/posts", methods=["GET"])
def get_posts():
    conn = get_db()
    rows = conn.execute(
        """
        SELECT id, company, role, question1, answer, reaction, topic, level, created_at
        FROM posts
        ORDER BY id DESC
        LIMIT 500
        """
    ).fetchall()
    conn.close()
    return jsonify([row_to_post(r) for r in rows])


@app.route("/count", methods=["GET"])
def count_posts():
    conn = get_db()
    count = conn.execute("SELECT COUNT(*) FROM posts").fetchone()[0]
    conn.close()
    return jsonify({"count": count})


@app.route("/stats", methods=["GET"])
def stats():
    conn = get_db()
    row = conn.execute(
        """
        SELECT COUNT(*) AS posts,
               COUNT(DISTINCT LOWER(TRIM(company))) AS companies,
               COUNT(DISTINCT LOWER(TRIM(role))) AS roles
        FROM posts
        """
    ).fetchone()
    conn.close()
    return jsonify(dict(row))


@app.route("/add", methods=["POST"])
def add_post():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Please send the form as JSON."}), 400

    # Honeypot field: real users never fill it, simple bots do
    if data.get("website"):
        return jsonify({"message": "Post added successfully"}), 201

    post = {field: clean(data.get(field), limit) for field, limit in LIMITS.items()}

    missing = [f for f in REQUIRED if not post[f]]
    if missing:
        names = {"company": "Company", "role": "Role", "question1": "Interview question"}
        return jsonify({"error": "Missing: " + ", ".join(names[f] for f in missing)}), 400

    if len(post["question1"]) < 10:
        return jsonify({"error": "Please describe the question in a bit more detail (10+ characters)."}), 400

    if rate_limited(client_ip()):
        return jsonify({"error": "You've shared a lot in a short time. Please try again in a few minutes."}), 429

    conn = get_db()
    cursor = conn.execute(
        """
        INSERT INTO posts (company, role, question1, answer, reaction, topic, level, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        """,
        (
            post["company"],
            post["role"],
            post["question1"],
            post["answer"],
            post["reaction"],
            post["topic"],
            post["level"],
        ),
    )
    conn.commit()
    row = conn.execute(
        "SELECT id, company, role, question1, answer, reaction, topic, level, created_at FROM posts WHERE id = ?",
        (cursor.lastrowid,),
    ).fetchone()
    conn.close()
    return jsonify({"message": "Post added successfully", "post": row_to_post(row)}), 201


@app.errorhandler(413)
def too_large(_):
    return jsonify({"error": "That post is too long."}), 413


init_db()

if __name__ == "__main__":
    app.run(debug=True)
