import json
import os
import re
import sqlite3
from flask import Flask, jsonify, render_template, request
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

app = Flask(__name__)
DB_PATH = os.path.join("data", "workers.db")
os.makedirs("data", exist_ok=True)

ACTIVE_MODEL = None


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                phone TEXT NOT NULL UNIQUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS workers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL DEFAULT 'Anonymous',
                phone TEXT NOT NULL DEFAULT 'Not provided',
                transcript TEXT NOT NULL,
                role TEXT NOT NULL,
                location TEXT NOT NULL,
                availability TEXT NOT NULL,
                language TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        # Safely add columns if an older workers.db already exists
        cols = [row[1] for row in conn.execute("PRAGMA table_info(workers)").fetchall()]
        if "name" not in cols:
            conn.execute("ALTER TABLE workers ADD COLUMN name TEXT NOT NULL DEFAULT 'Anonymous'")
        if "phone" not in cols:
            conn.execute("ALTER TABLE workers ADD COLUMN phone TEXT NOT NULL DEFAULT 'Not provided'")


def get_active_model(client):
    global ACTIVE_MODEL
    if ACTIVE_MODEL:
        return ACTIVE_MODEL

    preferred = [
        "qwen/qwen2.5-7b-instruct",
        "mistralai/mistral-7b-instruct-v0.3",
        "meta/llama-4-scout-17b-16e-instruct",
        "meta/llama-4-maverick-17b-128e-instruct",
    ]
    available = [m.id for m in client.models.list().data]

    for model in preferred:
        if model in available:
            ACTIVE_MODEL = model
            return ACTIVE_MODEL

    for mid in available:
        lower = mid.lower()
        if "instruct" in lower and not any(x in lower for x in ("embed", "reward", "guard", "vision", "nemotron")):
            ACTIVE_MODEL = mid
            return ACTIVE_MODEL

    ACTIVE_MODEL = available[0]
    return ACTIVE_MODEL


def fallback_parse(transcript: str):
    text = transcript.lower()
    roles = [
        "plumber", "electrician", "carpenter", "painter", "mason",
        "driver", "cleaner", "welder", "mechanic", "cook", "helper"
    ]
    role = next((r.capitalize() for r in roles if r in text), "General Worker")

    loc_match = re.search(r"\b(?:in|at|near|from)\s+([a-zA-Z\s]{2,25})", transcript, re.IGNORECASE)
    location = loc_match.group(1).strip(" .,!?") if loc_match else "Chennai"

    avail_match = re.search(
        r"\b(today|tomorrow|next\s+\d+\s+\w+|this\s+\w+|for\s+\d+\s+\w+|available\s+now)\b",
        transcript,
        re.IGNORECASE,
    )
    availability = avail_match.group(0).capitalize() if avail_match else "Immediate"

    return {"role": role, "location": location, "availability": availability}


def parse_with_nvidia(transcript: str, language: str):
    api_key = os.getenv("NVIDIA_API_KEY")
    if not api_key or api_key == "your_nvidia_api_key_here":
        return None, "NVIDIA_API_KEY is not set. Add it to your .env file to enable AI parsing."

    client = OpenAI(
        base_url="https://integrate.api.nvidia.com/v1",
        api_key=api_key,
    )

    completion = client.chat.completions.create(
        model=get_active_model(client),
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a JSON extractor. Output ONLY a raw JSON object with keys "
                    '"role", "location", and "availability" in simple English. '
                    "No markdown, no explanation, no extra text."
                ),
            },
            {
                "role": "user",
                "content": f'Language: {language}\nTranscript: "{transcript}"',
            },
        ],
        temperature=0.1,
        max_tokens=512,
    )

    text = (completion.choices[0].message.content or "").strip()
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()
    match = re.search(r"\{[^{}]*\}", text, re.DOTALL)

    if match:
        try:
            data = json.loads(match.group(0))
            return {
                "role": str(data.get("role") or "Not specified"),
                "location": str(data.get("location") or "Not specified"),
                "availability": str(data.get("availability") or "Not specified"),
            }, None
        except json.JSONDecodeError:
            pass

    return fallback_parse(transcript), None


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/signin", methods=["POST"])
def signin():
    data = request.get_json() or {}
    name = data.get("name", "").strip()
    phone = re.sub(r"\D", "", data.get("phone", ""))

    if not name:
        return jsonify({"error": "Please enter your name."}), 400
    if len(phone) < 10:
        return jsonify({"error": "Please enter a valid 10-digit mobile number."}), 400

    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO users (name, phone) VALUES (?, ?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name",
            (name, phone),
        )

    return jsonify({"name": name, "phone": phone}), 200


@app.route("/api/workers", methods=["GET"])
def get_workers():
    role_filter = request.args.get("role", "").strip().lower()
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute("SELECT * FROM workers ORDER BY id DESC").fetchall()

    workers = [dict(r) for r in rows]
    if role_filter:
        workers = [
            w for w in workers
            if role_filter in w["role"].lower() or role_filter in w["location"].lower()
        ]
    return jsonify(workers)


@app.route("/api/voice-profile", methods=["POST"])
def create_voice_profile():
    data = request.get_json() or {}
    transcript = data.get("transcript", "").strip()
    language = data.get("language", "en-IN")
    name = data.get("name", "").strip() or "Anonymous"
    phone = data.get("phone", "").strip() or "Not provided"

    if not transcript:
        return jsonify({"error": "No speech detected. Please try again."}), 400

    try:
        parsed, key_error = parse_with_nvidia(transcript, language)
        if key_error:
            return jsonify({"error": key_error}), 400
    except Exception as e:
        return jsonify({"error": f"AI parsing failed: {str(e)}"}), 500

    with sqlite3.connect(DB_PATH) as conn:
        cursor = conn.execute(
            "INSERT INTO workers (name, phone, transcript, role, location, availability, language) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                name,
                phone,
                transcript,
                parsed.get("role", "Not specified"),
                parsed.get("location", "Not specified"),
                parsed.get("availability", "Not specified"),
                language,
            ),
        )
        worker_id = cursor.lastrowid

    return jsonify({"id": worker_id, "name": name, "phone": phone, **parsed, "transcript": transcript}), 201


init_db()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print(f"Starting Nira Connect at http://localhost:{port} ...", flush=True)
    app.run(host="0.0.0.0", port=port, debug=False)