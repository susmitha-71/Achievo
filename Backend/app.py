
import os
import uuid
import requests

from datetime import timedelta
from flask import Flask, request, jsonify, session
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash

from database import get_db_connection, init_db
from Mocktest import mock_bp


# ==========================================
# FLASK CONFIGURATION
# ==========================================

app = Flask(__name__)

app.config["SECRET_KEY"] = os.environ.get(
    "ACHIEVO_SECRET_KEY",
    "achievo-development-secret-change-before-deployment"
)

app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = False
app.config["SESSION_COOKIE_NAME"] = "achievo_session"
app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=30)

CORS(
    app,
    resources={
        r"/*": {
            "origins": [
                "http://localhost:5173",
                "http://127.0.0.1:5173"
            ]
        }
    },
    supports_credentials=True
)


# ==========================================
# DATABASE
# ==========================================

init_db()

# ==========================================
# Profile DATABASE MIGRATION
# ==========================================

def migrate_profile_database():
    connection = get_db_connection()

    try:
        user_columns = [
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(users)"
            ).fetchall()
        ]

        if "bio" not in user_columns:
            connection.execute(
                "ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''"
            )

        if "avatar" not in user_columns:
            connection.execute(
                "ALTER TABLE users ADD COLUMN avatar TEXT DEFAULT ''"
            )

        achievement_columns = [
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(achievements)"
            ).fetchall()
        ]

        if "category" not in achievement_columns:
            connection.execute(
                "ALTER TABLE achievements ADD COLUMN category TEXT DEFAULT 'General'"
            )

        connection.commit()

    except Exception as error:
        connection.rollback()
        print("profile migration error:", error)
        raise

    finally:
        connection.close()


migrate_profile_database()

# ==========================================
# BLUEPRINTS
# ==========================================

app.register_blueprint(mock_bp)


# ==========================================
# OLLAMA CONFIGURATION
# ==========================================

OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_TAGS_URL = "http://127.0.0.1:11434/api/tags"

MODEL = "llama3.2:3b"


# ==========================================
# AI SYSTEM PROMPT
# ==========================================

SYSTEM_PROMPT = """
You are Achievo AI, a friendly personal learning assistant.

Help students with:
- Programming
- Technology
- Academic studies
- Career guidance
- Interview preparation
- Mock test preparation
- General questions

Explain concepts in simple language.
Give examples and step-by-step explanations when useful.

Be friendly, supportive and clear.
Never invent facts.
Admit when you are unsure.

Use the user's account name naturally when appropriate.
Do not assume personal information that the user has not provided.
"""


# ==========================================
# COMMON HELPERS
# ==========================================

def get_user_data(user):
    return {
        "user_id": user["user_id"],
        "username": user["username"],
        "name": user["username"],
        "email": user["email"],
        "bio": user["bio"] or "",
        "avatar": user["avatar"] or ""
    }


def get_logged_in_user(connection):
    user_id = session.get("user_id")

    if not user_id:
        return None

    return connection.execute("""
        SELECT user_id, username, email, bio, avatar
        FROM users
        WHERE user_id = ?
    """, (user_id,)).fetchone()


# ==========================================
# STUDY PLANNER API
# ==========================================

@app.route("/api/planner/tasks", methods=["GET"])
def get_planner_tasks():
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return jsonify({"error": "Please login first."}), 401

        rows = connection.execute("""
            SELECT id, title, description, subject, task_date,
                   start_time, end_time, priority, status, created_at
            FROM study_tasks
            WHERE user_id = ?
            ORDER BY task_date ASC, start_time ASC
        """, (user["user_id"],)).fetchall()

        return jsonify({
            "tasks": [dict(row) for row in rows]
        }), 200

    except Exception as e:
        print("Planner GET error:", e)
        return jsonify({"error": "Unable to load planner tasks."}), 500

    finally:
        connection.close()


@app.route("/api/planner/tasks", methods=["POST"])
def add_planner_task():
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return jsonify({"error": "Please login first."}), 401

        data = request.get_json(silent=True) or {}

        title = (data.get("title") or "").strip()

        if not title:
            return jsonify({"error": "Task title is required."}), 400

        cursor = connection.execute("""
            INSERT INTO study_tasks
            (user_id, title, description, subject, task_date,
             start_time, end_time, priority, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            user["user_id"],
            title,
            data.get("description", ""),
            data.get("subject", ""),
            data.get("task_date"),
            data.get("start_time"),
            data.get("end_time"),
            data.get("priority", "Medium"),
            data.get("status", "Pending")
        ))

        connection.commit()

        task = connection.execute("""
            SELECT * FROM study_tasks
            WHERE id = ? AND user_id = ?
        """, (cursor.lastrowid, user["user_id"])).fetchone()

        return jsonify({
            "message": "Task added successfully.",
            "task": dict(task)
        }), 201

    except Exception as e:
        connection.rollback()
        print("Planner POST error:", e)
        return jsonify({"error": "Unable to add task."}), 500

    finally:
        connection.close()


@app.route("/api/planner/tasks/<int:task_id>", methods=["PUT"])
def update_planner_task(task_id):
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return jsonify({"error": "Please login first."}), 401

        data = request.get_json(silent=True) or {}

        allowed_fields = {
            "title", "description", "subject", "task_date",
            "start_time", "end_time", "priority", "status"
        }

        updates = {
            key: value
            for key, value in data.items()
            if key in allowed_fields
        }

        if not updates:
            return jsonify({"error": "No valid fields provided."}), 400

        if "title" in updates:
            updates["title"] = (updates["title"] or "").strip()

            if not updates["title"]:
                return jsonify({"error": "Task title is required."}), 400

        existing = connection.execute("""
            SELECT id FROM study_tasks
            WHERE id = ? AND user_id = ?
        """, (task_id, user["user_id"])).fetchone()

        if not existing:
            return jsonify({"error": "Task not found."}), 404

        set_clause = ", ".join(
            f"{field} = ?" for field in updates
        )

        values = list(updates.values()) + [
            task_id,
            user["user_id"]
        ]

        connection.execute(
            f"""
            UPDATE study_tasks
            SET {set_clause}
            WHERE id = ? AND user_id = ?
            """,
            values
        )

        connection.commit()

        task = connection.execute("""
            SELECT * FROM study_tasks
            WHERE id = ? AND user_id = ?
        """, (task_id, user["user_id"])).fetchone()

        return jsonify({
            "message": "Task updated successfully.",
            "task": dict(task)
        }), 200

    except Exception as e:
        connection.rollback()
        print("Planner PUT error:", e)
        return jsonify({"error": "Unable to update task."}), 500

    finally:
        connection.close()


@app.route("/api/planner/tasks/<int:task_id>", methods=["DELETE"])
def delete_planner_task(task_id):
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return jsonify({"error": "Please login first."}), 401

        cursor = connection.execute("""
            DELETE FROM study_tasks
            WHERE id = ? AND user_id = ?
        """, (task_id, user["user_id"]))

        if cursor.rowcount == 0:
            return jsonify({"error": "Task not found."}), 404

        connection.commit()

        return jsonify({
            "message": "Task deleted successfully."
        }), 200

    except Exception as e:
        connection.rollback()
        print("Planner DELETE error:", e)
        return jsonify({"error": "Unable to delete task."}), 500

    finally:
        connection.close()



def unauthorized_response():

    return jsonify({
        "error": "Please log in to continue."
    }), 401


def call_ollama(messages, username):

    personalized_prompt = (
        SYSTEM_PROMPT
        + f"\n\nThe logged-in user's account name is {username}."
    )

    response = requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": personalized_prompt
                },
                *messages
            ],
            "stream": False
        },
        timeout=180
    )

    response.raise_for_status()

    result = response.json()

    answer = result.get("message", {}).get("content")

    if not isinstance(answer, str) or not answer.strip():
        raise ValueError("Ollama returned an empty response.")

    return answer.strip()


# ==========================================
# MOCK INTERVIEW API
# ==========================================

import json


def ensure_interview_columns(connection):
    """Safely add interview detail columns to existing databases."""

    existing_columns = {
        row["name"]
        for row in connection.execute(
            "PRAGMA table_info(interview_sessions)"
        ).fetchall()
    }

    required_columns = {
        "questions": "TEXT DEFAULT '[]'",
        "answers": "TEXT DEFAULT '[]'",
        "review": "TEXT DEFAULT '[]'",
        "status": "TEXT DEFAULT 'completed'"
    }

    for column, definition in required_columns.items():
        if column not in existing_columns:
            connection.execute(
                f"ALTER TABLE interview_sessions "
                f"ADD COLUMN {column} {definition}"
            )


def extract_json(text):
    """Extract JSON from an Ollama response, including fenced JSON."""

    text = text.strip()

    if text.startswith("```"):
        text = text.replace("```json", "", 1)
        text = text.replace("```", "").strip()

    start = text.find("{")
    end = text.rfind("}")

    if start != -1 and end != -1:
        return json.loads(text[start:end + 1])

    start = text.find("[")
    end = text.rfind("]")

    if start != -1 and end != -1:
        return json.loads(text[start:end + 1])

    raise ValueError("AI did not return valid JSON.")


# ==========================================
# START INTERVIEW
# ==========================================

@app.route("/api/interview/start", methods=["POST"])
def start_interview():

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        data = request.get_json(silent=True) or {}

        category = data.get("category", "General")
        difficulty = data.get("difficulty", "Medium")
        question_count = data.get("question_count", 5)

        if not isinstance(category, str) or not isinstance(difficulty, str):
            return jsonify({"error": "Invalid interview settings."}), 400

        category = category.strip() or "General"
        difficulty = difficulty.strip() or "Medium"

        if len(category) > 100 or len(difficulty) > 50:
            return jsonify({"error": "Interview settings are too long."}), 400

        try:
            question_count = int(question_count)
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid question count."}), 400

        if question_count < 1 or question_count > 20:
            return jsonify({
                "error": "Choose between 1 and 20 questions."
            }), 400

        prompt = f"""
Create exactly {question_count} interview questions.

Interview category: {category}
Difficulty: {difficulty}

Return ONLY valid JSON in this format:
{{
  "questions": [
    {{
      "id": 1,
      "question": "Question text",
      "topic": "Topic name"
    }}
  ]
}}

Rules:
- Questions must be clear and relevant.
- Do not include answers.
- Do not repeat questions.
- Return exactly {question_count} questions.
"""

        ai_response = call_ollama(
            [{"role": "user", "content": prompt}],
            user["username"]
        )

        result = extract_json(ai_response)

        questions = result.get("questions") if isinstance(result, dict) else result

        if not isinstance(questions, list) or len(questions) != question_count:
            return jsonify({
                "error": "AI could not generate the requested questions. Please try again."
            }), 502

        clean_questions = []

        for index, item in enumerate(questions, start=1):
            if isinstance(item, str):
                question_text = item.strip()
                topic = category
            elif isinstance(item, dict):
                question_text = str(item.get("question", "")).strip()
                topic = str(item.get("topic", category)).strip()
            else:
                continue

            if question_text:
                clean_questions.append({
                    "id": index,
                    "question": question_text,
                    "topic": topic or category
                })

        if len(clean_questions) != question_count:
            return jsonify({
                "error": "AI generated incomplete questions. Please try again."
            }), 502

        interview_id = str(uuid.uuid4())

        ensure_interview_columns(connection)

        connection.execute("""
            INSERT INTO interview_sessions (
                user_id,
                interview_id,
                category,
                difficulty,
                score,
                questions,
                answers,
                status
            )
            VALUES (?, ?, ?, ?, 0, ?, '[]', 'in_progress')
        """, (
            user["user_id"],
            interview_id,
            category,
            difficulty,
            json.dumps(clean_questions)
        ))

        connection.commit()

        return jsonify({
            "message": "Interview started successfully.",
            "interview_id": interview_id,
            "questions": clean_questions
        }), 201

    except requests.exceptions.ConnectionError:
        return jsonify({"error": "Ollama is not running. Start Ollama first."}), 503

    except requests.exceptions.Timeout:
        return jsonify({"error": "AI request timed out. Please try again."}), 504

    except (requests.exceptions.RequestException, ValueError, json.JSONDecodeError) as error:
        connection.rollback()
        print("Interview start AI error:", error)
        return jsonify({"error": "Could not generate interview questions."}), 502

    except Exception as error:
        connection.rollback()
        print("Interview start error:", error)
        return jsonify({"error": "Could not start the interview."}), 500

    finally:
        connection.close()


# ==========================================
# SUBMIT AND EVALUATE INTERVIEW
# ==========================================

@app.route("/api/interview/submit", methods=["POST"])
def submit_interview():

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        data = request.get_json(silent=True) or {}

        interview_id = data.get("interview_id")
        answers = data.get("answers")

        if not isinstance(interview_id, str) or not interview_id.strip():
            return jsonify({"error": "Interview ID is required."}), 400

        if not isinstance(answers, list) or not answers:
            return jsonify({"error": "Please provide your answers."}), 400

        if len(answers) > 20:
            return jsonify({"error": "Too many answers submitted."}), 400

        ensure_interview_columns(connection)

        interview = connection.execute("""
            SELECT *
            FROM interview_sessions
            WHERE interview_id = ?
            AND user_id = ?
        """, (
            interview_id,
            user["user_id"]
        )).fetchone()

        if not interview:
            return jsonify({"error": "Interview not found."}), 404

        if interview["status"] != "in_progress":
            return jsonify({"error": "This interview has already been submitted."}), 409

        questions = json.loads(interview["questions"] or "[]")

        if len(answers) != len(questions):
            return jsonify({
                "error": "Please answer all interview questions before submitting."
            }), 400

        normalized_answers = []

        for index, answer in enumerate(answers):
            if isinstance(answer, dict):
                answer_text = str(
                    answer.get("answer", answer.get("text", ""))
                ).strip()
            else:
                answer_text = str(answer).strip()

            normalized_answers.append({
                "question_id": questions[index]["id"],
                "question": questions[index]["question"],
                "answer": answer_text
            })

        evaluation_prompt = f"""
Evaluate this student's mock interview fairly.

Category: {interview["category"]}
Difficulty: {interview["difficulty"]}

Questions and student answers:
{json.dumps(normalized_answers, ensure_ascii=False)}

Return ONLY valid JSON using this exact structure:
{{
  "score": 75,
  "feedback": "Overall interview feedback.",
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Improvement 1", "Improvement 2"],
  "review": [
    {{
      "question": "Original question",
      "answer": "Student answer",
      "feedback": "Specific feedback",
      "suggested_answer": "Example of a stronger answer"
    }}
  ]
}}

Rules:
- Score must be an integer from 0 to 100.
- Evaluate accuracy, clarity, relevance and completeness.
- Be constructive and supportive.
- Do not give high scores for empty answers.
- Include one review item for every question.
"""

        ai_response = call_ollama(
            [{"role": "user", "content": evaluation_prompt}],
            user["username"]
        )

        result = extract_json(ai_response)

        score = max(0, min(100, float(result.get("score", 0))))

        feedback = str(result.get("feedback", "Interview evaluated."))

        strengths = result.get("strengths", [])
        improvements = result.get("improvements", [])
        review = result.get("review", [])

        if not isinstance(strengths, list):
            strengths = []

        if not isinstance(improvements, list):
            improvements = []

        if not isinstance(review, list):
            review = []

        if len(review) != len(questions):
            review = [
                {
                    "question": item["question"],
                    "answer": normalized_answers[index]["answer"],
                    "feedback": "Review this answer and try to improve its clarity and detail.",
                    "suggested_answer": ""
                }
                for index, item in enumerate(questions)
            ]

        connection.execute("""
            UPDATE interview_sessions
            SET score = ?,
                feedback = ?,
                strengths = ?,
                improvements = ?,
                answers = ?,
                status = 'completed'
            WHERE interview_id = ?
            AND user_id = ?
        """, (
            score,
            feedback,
            json.dumps(strengths, ensure_ascii=False),
            json.dumps(improvements, ensure_ascii=False),
            json.dumps(normalized_answers, ensure_ascii=False),
            interview_id,
            user["user_id"]
        ))

        connection.commit()

        return jsonify({
            "message": "Interview evaluated successfully.",
            "interview_id": interview_id,
            "score": score,
            "percentage": score,
            "feedback": feedback,
            "overall_feedback": feedback,
            "strengths": strengths,
            "improvements": improvements,
            "review": review
        }), 200

    except requests.exceptions.ConnectionError:
        connection.rollback()
        return jsonify({"error": "Ollama is not running. Start Ollama first."}), 503

    except requests.exceptions.Timeout:
        connection.rollback()
        return jsonify({"error": "AI evaluation timed out. Please try again."}), 504

    except (requests.exceptions.RequestException, ValueError, json.JSONDecodeError) as error:
        connection.rollback()
        print("Interview evaluation AI error:", error)
        return jsonify({"error": "Could not evaluate your interview."}), 502

    except Exception as error:
        connection.rollback()
        print("Interview submit error:", error)
        return jsonify({"error": "Could not submit the interview."}), 500

    finally:
        connection.close()


# ==========================================
# GET LOGGED-IN USER'S INTERVIEW HISTORY
# ==========================================

@app.route("/api/interview/history", methods=["GET"])
def get_interview_history():

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        ensure_interview_columns(connection)
        connection.commit()

        rows = connection.execute("""
            SELECT
                interview_id,
                category,
                difficulty,
                score,
                feedback,
                strengths,
                improvements,
                questions,
                answers,
                status,
                created_at
            FROM interview_sessions
            WHERE user_id = ?
            ORDER BY created_at DESC
        """, (user["user_id"],)).fetchall()

        history = []

        for row in rows:
            item = dict(row)

            for field in ["questions", "answers", "strengths", "improvements"]:
                try:
                    item[field] = json.loads(item[field] or "[]")
                except (TypeError, json.JSONDecodeError):
                    item[field] = []

            history.append(item)

        return jsonify({
            "history": history,
            "interviews": history
        }), 200

    except Exception as error:
        print("Interview history error:", error)
        return jsonify({"error": "Could not load interview history."}), 500

    finally:
        connection.close()

# ==========================================
# REGISTER
# ==========================================

@app.route("/api/auth/register", methods=["POST"])
def register():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    name = data.get("name", "")
    email = data.get("email", "")
    password = data.get("password", "")

    if not all(
        isinstance(value, str)
        for value in [name, email, password]
    ):
        return jsonify({"error": "Invalid input data."}), 400

    name = name.strip()
    email = email.strip().lower()

    if not name or not email or not password:
        return jsonify({
            "error": "Please fill in all fields."
        }), 400

    if len(name) > 100 or len(email) > 254:
        return jsonify({
            "error": "Name or email is too long."
        }), 400

    if "@" not in email or "." not in email.split("@")[-1]:
        return jsonify({
            "error": "Please enter a valid email address."
        }), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters."
        }), 400

    if len(password) > 128:
        return jsonify({
            "error": "Password is too long."
        }), 400

    user_id = str(uuid.uuid4())
    password_hash = generate_password_hash(password)

    connection = get_db_connection()

    try:

        connection.execute("""
            INSERT INTO users (
                user_id,
                username,
                email,
                password_hash
            )
            VALUES (?, ?, ?, ?)
        """, (
            user_id,
            name,
            email,
            password_hash
        ))

        connection.commit()

        # FIX: Include bio and avatar when retrieving the new user.
        user = connection.execute("""
            SELECT user_id, username, email, bio, avatar
            FROM users
            WHERE user_id = ?
        """, (user_id,)).fetchone()

        session.clear()
        session["user_id"] = user_id
        session.permanent = True

        return jsonify({
            "message": "Account created successfully!",
            "user": get_user_data(user)
        }), 201

    except Exception as error:

        connection.rollback()

        if "UNIQUE constraint failed: users.email" in str(error):
            return jsonify({
                "error": "An account with this email already exists."
            }), 409

        print("Registration error:", error)

        return jsonify({
            "error": "Could not create your account."
        }), 500

    finally:
        connection.close()



# ==========================================
# LOGIN
# ==========================================

@app.route("/api/auth/login", methods=["POST"])
def login():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    email = data.get("email", "")
    password = data.get("password", "")

    if not isinstance(email, str) or not isinstance(password, str):
        return jsonify({"error": "Invalid input data."}), 400

    email = email.strip().lower()

    if not email or not password:
        return jsonify({
            "error": "Please enter your email and password."
        }), 400

    connection = get_db_connection()

    try:

        user = connection.execute("""
            SELECT *
            FROM users
            WHERE email = ?
        """, (email,)).fetchone()

        if not user or not user["password_hash"]:
            return jsonify({
                "error": "Invalid email or password."
            }), 401

        if not check_password_hash(user["password_hash"], password):
            return jsonify({
                "error": "Invalid email or password."
            }), 401

        session.clear()
        session["user_id"] = user["user_id"]
        session.permanent = True

        return jsonify({
            "message": "Login successful!",
            "user": get_user_data(user)
        }), 200

    except Exception as error:

        print("Login error:", error)

        return jsonify({
            "error": "Something went wrong during login."
        }), 500

    finally:
        connection.close()


# ==========================================
# RESTORE SESSION
# ==========================================

@app.route("/api/auth/me", methods=["GET"])
def get_current_user():

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            session.clear()
            return unauthorized_response()

        return jsonify({
            "user": get_user_data(user)
        }), 200

    except Exception as error:

        print("Session restore error:", error)

        return jsonify({
            "error": "Could not restore your session."
        }), 500

    finally:
        connection.close()


# ==========================================
# LOGOUT
# ==========================================

@app.route("/api/auth/logout", methods=["POST"])
def logout():

    session.clear()

    return jsonify({
        "message": "Logged out successfully."
    }), 200


# ==========================================
# ACCOUNT DETAILS
# ==========================================

# ==========================================
# Profile - GET PROFILE
# ==========================================

@app.route("/api/profile", methods=["GET"])
def get_profile():
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        achievements = connection.execute("""
            SELECT
                id,
                achievement_name,
                description,
                category,
                unlocked,
                unlocked_at
            FROM achievements
            WHERE user_id = ?
            ORDER BY id DESC
        """, (user["user_id"],)).fetchall()

        achievement_list = []

        for item in achievements:
            achievement_list.append({
                "id": item["id"],
                "title": item["achievement_name"],
                "description": item["description"] or "",
                "category": item["category"] or "General",
                "date": item["unlocked_at"]
            })

        profile = get_user_data(user)
        profile["achievements"] = achievement_list

        return jsonify({
            "profile": profile
        }), 200

    except Exception as error:
        print("Profile error:", error)

        return jsonify({
            "error": "Could not load account details."
        }), 500

    finally:
        connection.close()


# ==========================================
# Profile - UPDATE PROFILE
# ==========================================

@app.route("/api/profile", methods=["PUT"])
def update_profile():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    username = data.get("username")
    bio = data.get("bio")
    avatar = data.get("avatar")

    if username is not None:
        if not isinstance(username, str):
            return jsonify({"error": "Invalid username."}), 400

        username = username.strip()

        if not username or len(username) > 100:
            return jsonify({
                "error": "Username must contain between 1 and 100 characters."
            }), 400

    if bio is not None:
        if not isinstance(bio, str) or len(bio) > 500:
            return jsonify({"error": "Bio must be under 500 characters."}), 400

    if avatar is not None:
        if not isinstance(avatar, str):
            return jsonify({"error": "Invalid avatar."}), 400

        if len(avatar) > 5_000_000:
            return jsonify({"error": "Avatar image is too large."}), 400

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        # Keep existing values when a field isn't supplied.
        new_username = (
            username if username is not None else user["username"]
        )
        new_bio = bio if bio is not None else user["bio"]
        new_avatar = avatar if avatar is not None else user["avatar"]

        connection.execute("""
            UPDATE users
            SET username = ?,
                bio = ?,
                avatar = ?
            WHERE user_id = ?
        """, (
            new_username,
            new_bio,
            new_avatar,
            user["user_id"]
        ))

        connection.commit()

        updated_user = connection.execute("""
            SELECT user_id, username, email, bio, avatar
            FROM users
            WHERE user_id = ?
        """, (user["user_id"],)).fetchone()

        return jsonify({
            "message": "Profile updated successfully.",
            "profile": get_user_data(updated_user)
        }), 200

    except Exception as error:
        connection.rollback()
        print("Profile update error:", error)

        return jsonify({
            "error": "Could not update account details."
        }), 500

    finally:
        connection.close()


# ==========================================
# Profile - ADD ACHIEVEMENT
# ==========================================

@app.route("/api/profile/achievements", methods=["POST"])
def add_achievement():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    title = data.get("title", "")
    description = data.get("description", "")
    category = data.get("category", "General")

    if not all(
        isinstance(value, str)
        for value in [title, description, category]
    ):
        return jsonify({"error": "Invalid achievement data."}), 400

    title = title.strip()
    description = description.strip()
    category = category.strip() or "General"

    if not title:
        return jsonify({"error": "Achievement title is required."}), 400

    if len(title) > 150 or len(description) > 1000 or len(category) > 50:
        return jsonify({"error": "Achievement details are too long."}), 400

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        cursor = connection.execute("""
            INSERT INTO achievements (
                user_id,
                achievement_name,
                description,
                category,
                unlocked,
                unlocked_at
            )
            VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
        """, (
            user["user_id"],
            title,
            description,
            category
        ))

        achievement_id = cursor.lastrowid
        connection.commit()

        achievement = connection.execute("""
            SELECT id, achievement_name, description, category, unlocked_at
            FROM achievements
            WHERE id = ?
            AND user_id = ?
        """, (
            achievement_id,
            user["user_id"]
        )).fetchone()

        return jsonify({
            "message": "Achievement saved successfully.",
            "achievement": {
                "id": achievement["id"],
                "title": achievement["achievement_name"],
                "description": achievement["description"] or "",
                "category": achievement["category"] or "General",
                "date": achievement["unlocked_at"]
            }
        }), 201

    except Exception as error:
        connection.rollback()
        print("Add achievement error:", error)

        return jsonify({
            "error": "Could not save achievement."
        }), 500

    finally:
        connection.close()


# ==========================================
# Profile - DELETE OWN ACHIEVEMENT
# ==========================================

@app.route(
    "/api/profile/achievements/<int:achievement_id>",
    methods=["DELETE"]
)
def delete_achievement(achievement_id):
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        result = connection.execute("""
            DELETE FROM achievements
            WHERE id = ?
            AND user_id = ?
        """, (
            achievement_id,
            user["user_id"]
        ))

        if result.rowcount == 0:
            connection.rollback()

            return jsonify({
                "error": "Achievement not found."
            }), 404

        connection.commit()

        return jsonify({
            "message": "Achievement deleted successfully."
        }), 200

    except Exception as error:
        connection.rollback()
        print("Delete achievement error:", error)

        return jsonify({
            "error": "Could not delete achievement."
        }), 500

    finally:
        connection.close()

# ==========================================
# CREATE NEW CHAT
# ==========================================

@app.route("/api/chats", methods=["POST"])
def create_chat():

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        conversation_id = str(uuid.uuid4())

        connection.execute("""
            INSERT INTO chat_conversations (
                conversation_id,
                user_id,
                title
            )
            VALUES (?, ?, ?)
        """, (
            conversation_id,
            user["user_id"],
            "New Chat"
        ))

        connection.commit()

        return jsonify({
            "message": "New chat created.",
            "conversation": {
                "conversation_id": conversation_id,
                "title": "New Chat",
                "messages": []
            }
        }), 201

    except Exception as error:

        connection.rollback()
        print("Create chat error:", error)

        return jsonify({
            "error": "Could not create a new chat."
        }), 500

    finally:
        connection.close()


# ==========================================
# GET CURRENT USER'S CHAT LIST
# ==========================================

@app.route("/api/chats", methods=["GET"])
def get_chats():

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        chats = connection.execute("""
            SELECT
                conversation_id,
                title,
                created_at,
                updated_at
            FROM chat_conversations
            WHERE user_id = ?
            ORDER BY updated_at DESC
        """, (user["user_id"],)).fetchall()

        return jsonify({
            "chats": [
                dict(chat) for chat in chats
            ]
        }), 200

    except Exception as error:

        print("Get chats error:", error)

        return jsonify({
            "error": "Could not load your conversations."
        }), 500

    finally:
        connection.close()


# ==========================================
# GET ONE CHAT AND ITS MESSAGES
# ==========================================

@app.route("/api/chats/<conversation_id>", methods=["GET"])
def get_chat(conversation_id):

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        conversation = connection.execute("""
            SELECT
                conversation_id,
                title,
                created_at,
                updated_at
            FROM chat_conversations
            WHERE conversation_id = ?
            AND user_id = ?
        """, (
            conversation_id,
            user["user_id"]
        )).fetchone()

        if not conversation:
            return jsonify({
                "error": "Conversation not found."
            }), 404

        messages = connection.execute("""
            SELECT
                message_id,
                role,
                content,
                created_at
            FROM chat_messages
            WHERE conversation_id = ?
            ORDER BY message_id ASC
        """, (conversation_id,)).fetchall()

        return jsonify({
            "conversation": dict(conversation),
            "messages": [
                dict(message) for message in messages
            ]
        }), 200

    except Exception as error:

        print("Get conversation error:", error)

        return jsonify({
            "error": "Could not load this conversation."
        }), 500

    finally:
        connection.close()


# ==========================================
# SEND MESSAGE AND SAVE CHAT
# ==========================================

@app.route(
    "/api/chats/<conversation_id>/messages",
    methods=["POST"]
)
def send_chat_message(conversation_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    content = data.get("content", "")

    if not isinstance(content, str):
        return jsonify({"error": "Invalid message."}), 400

    content = content.strip()

    if not content:
        return jsonify({"error": "Message cannot be empty."}), 400

    if len(content) > 5000:
        return jsonify({
            "error": "Message is too long. Maximum 5000 characters."
        }), 400

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        # Check that this conversation belongs to this account.
        conversation = connection.execute("""
            SELECT conversation_id, title
            FROM chat_conversations
            WHERE conversation_id = ?
            AND user_id = ?
        """, (
            conversation_id,
            user["user_id"]
        )).fetchone()

        if not conversation:
            return jsonify({
                "error": "Conversation not found."
            }), 404

        # Retrieve ONLY this conversation's messages.
        previous_messages = connection.execute("""
            SELECT role, content
            FROM chat_messages
            WHERE conversation_id = ?
            ORDER BY message_id ASC
        """, (conversation_id,)).fetchall()

        history = [
            {
                "role": message["role"],
                "content": message["content"]
            }
            for message in previous_messages[-20:]
        ]

        history.append({
            "role": "user",
            "content": content
        })

        # Generate the response using the logged-in user's context.
        answer = call_ollama(
            history,
            user["username"]
        )

        # Save both messages only after receiving the AI response.
        connection.execute("""
            INSERT INTO chat_messages (
                conversation_id,
                role,
                content
            )
            VALUES (?, ?, ?)
        """, (
            conversation_id,
            "user",
            content
        ))

        connection.execute("""
            INSERT INTO chat_messages (
                conversation_id,
                role,
                content
            )
            VALUES (?, ?, ?)
        """, (
            conversation_id,
            "assistant",
            answer
        ))

        # Use the first user message as the conversation title.
        if conversation["title"] == "New Chat":

            title = content[:45]

            connection.execute("""
                UPDATE chat_conversations
                SET title = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE conversation_id = ?
                AND user_id = ?
            """, (
                title,
                conversation_id,
                user["user_id"]
            ))

        else:

            connection.execute("""
                UPDATE chat_conversations
                SET updated_at = CURRENT_TIMESTAMP
                WHERE conversation_id = ?
                AND user_id = ?
            """, (
                conversation_id,
                user["user_id"]
            ))

        connection.commit()

        return jsonify({
            "message": "Message saved successfully.",
            "user_message": content,
            "answer": answer,
            "conversation_id": conversation_id
        }), 200

    except requests.exceptions.ConnectionError:

        connection.rollback()

        return jsonify({
            "error": "Ollama is not running. Please start Ollama."
        }), 503

    except requests.exceptions.Timeout:

        connection.rollback()

        return jsonify({
            "error": "AI response timed out. Please try again."
        }), 504

    except requests.exceptions.HTTPError as error:

        connection.rollback()
        print("Ollama HTTP error:", error)

        return jsonify({
            "error": "Ollama returned an error. Check your model."
        }), 502

    except Exception as error:

        connection.rollback()
        print("Send message error:", error)

        return jsonify({
            "error": "Could not process your message."
        }), 500

    finally:
        connection.close()


# ==========================================
# DELETE ONE CHAT
# ==========================================

@app.route("/api/chats/<conversation_id>", methods=["DELETE"])
def delete_chat(conversation_id):

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        result = connection.execute("""
            DELETE FROM chat_conversations
            WHERE conversation_id = ?
            AND user_id = ?
        """, (
            conversation_id,
            user["user_id"]
        ))

        connection.commit()

        if result.rowcount == 0:
            return jsonify({
                "error": "Conversation not found."
            }), 404

        return jsonify({
            "message": "Conversation deleted successfully."
        }), 200

    except Exception as error:

        connection.rollback()
        print("Delete chat error:", error)

        return jsonify({
            "error": "Could not delete this conversation."
        }), 500

    finally:
        connection.close()


# ==========================================
# LEGACY CHAT ENDPOINT
# ==========================================

@app.route("/chat", methods=["POST"])
def chat():

    connection = get_db_connection()

    try:

        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({"error": "Invalid request data."}), 400

        messages = data.get("messages", [])

        if not isinstance(messages, list) or not messages:
            return jsonify({"error": "Please enter a question."}), 400

        conversation = []

        for message in messages[-20:]:

            if not isinstance(message, dict):
                continue

            role = message.get("role")
            content = message.get("content", "")

            if role not in ["user", "assistant"]:
                continue

            if not isinstance(content, str) or not content.strip():
                continue

            conversation.append({
                "role": role,
                "content": content[:5000]
            })

        if not conversation or conversation[-1]["role"] != "user":
            return jsonify({
                "error": "Please send a valid question."
            }), 400

        answer = call_ollama(
            conversation,
            user["username"]
        )

        return jsonify({
            "answer": answer,
            "model": MODEL
        }), 200

    except requests.exceptions.ConnectionError:

        return jsonify({
            "error": "Ollama is not running."
        }), 503

    except requests.exceptions.Timeout:

        return jsonify({
            "error": "AI response timed out."
        }), 504

    except Exception as error:

        print("Chat error:", error)

        return jsonify({
            "error": "Something went wrong in the chatbot."
        }), 500

    finally:
        connection.close()


# ==========================================
# HOME
# ==========================================

# ==========================================
# COMMUNITY - GET ALL POSTS
# ==========================================

@app.route("/api/community/posts", methods=["GET"])
def get_community_posts():

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        posts = connection.execute("""
            SELECT
                p.id,
                p.user_id,
                u.username,
                p.content,
                p.created_at,
                p.updated_at,

                (
                    SELECT COUNT(*)
                    FROM post_likes l
                    WHERE l.post_id = p.id
                ) AS like_count,

                (
                    SELECT COUNT(*)
                    FROM post_comments c
                    WHERE c.post_id = p.id
                ) AS comment_count,

                EXISTS (
                    SELECT 1
                    FROM post_likes l
                    WHERE l.post_id = p.id
                    AND l.user_id = ?
                ) AS liked_by_me

            FROM community_posts p
            JOIN users u ON p.user_id = u.user_id
            ORDER BY p.created_at DESC, p.id DESC
        """, (user["user_id"],)).fetchall()

        return jsonify({
            "posts": [dict(post) for post in posts]
        }), 200

    except Exception as error:
        print("Community feed error:", error)

        return jsonify({
            "error": "Could not load community posts."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - CREATE POST
# ==========================================

@app.route("/api/community/posts", methods=["POST"])
def create_community_post():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    content = data.get("content", "")

    if not isinstance(content, str):
        return jsonify({"error": "Invalid post content."}), 400

    content = content.strip()

    if not content:
        return jsonify({"error": "Post cannot be empty."}), 400

    if len(content) > 3000:
        return jsonify({
            "error": "Post cannot exceed 3000 characters."
        }), 400

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        cursor = connection.execute("""
            INSERT INTO community_posts (user_id, content)
            VALUES (?, ?)
        """, (user["user_id"], content))

        post_id = cursor.lastrowid

        connection.commit()

        post = connection.execute("""
            SELECT
                p.id,
                p.user_id,
                u.username,
                p.content,
                p.created_at,
                p.updated_at
            FROM community_posts p
            JOIN users u ON p.user_id = u.user_id
            WHERE p.id = ?
        """, (post_id,)).fetchone()

        result = dict(post)
        result["like_count"] = 0
        result["comment_count"] = 0
        result["liked_by_me"] = False

        return jsonify({
            "message": "Post created successfully.",
            "post": result
        }), 201

    except Exception as error:
        connection.rollback()
        print("Create post error:", error)

        return jsonify({
            "error": "Could not create your post."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - EDIT OWN POST
# ==========================================

@app.route("/api/community/posts/<int:post_id>", methods=["PUT"])
def update_community_post(post_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    content = data.get("content", "")

    if not isinstance(content, str):
        return jsonify({"error": "Invalid post content."}), 400

    content = content.strip()

    if not content:
        return jsonify({"error": "Post cannot be empty."}), 400

    if len(content) > 3000:
        return jsonify({
            "error": "Post cannot exceed 3000 characters."
        }), 400

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        result = connection.execute("""
            UPDATE community_posts
            SET content = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            AND user_id = ?
        """, (content, post_id, user["user_id"]))

        if result.rowcount == 0:
            connection.rollback()

            return jsonify({
                "error": "Post not found or you do not own this post."
            }), 404

        connection.commit()

        return jsonify({
            "message": "Post updated successfully."
        }), 200

    except Exception as error:
        connection.rollback()
        print("Update post error:", error)

        return jsonify({
            "error": "Could not update your post."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - DELETE OWN POST
# ==========================================

@app.route("/api/community/posts/<int:post_id>", methods=["DELETE"])
def delete_community_post(post_id):

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        result = connection.execute("""
            DELETE FROM community_posts
            WHERE id = ?
            AND user_id = ?
        """, (post_id, user["user_id"]))

        if result.rowcount == 0:
            connection.rollback()

            return jsonify({
                "error": "Post not found or you do not own this post."
            }), 404

        connection.commit()

        return jsonify({
            "message": "Post deleted successfully."
        }), 200

    except Exception as error:
        connection.rollback()
        print("Delete post error:", error)

        return jsonify({
            "error": "Could not delete your post."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - LIKE / UNLIKE POST
# ==========================================

@app.route(
    "/api/community/posts/<int:post_id>/like",
    methods=["POST"]
)
def toggle_community_like(post_id):

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        post = connection.execute("""
            SELECT id
            FROM community_posts
            WHERE id = ?
        """, (post_id,)).fetchone()

        if not post:
            return jsonify({"error": "Post not found."}), 404

        existing_like = connection.execute("""
            SELECT id
            FROM post_likes
            WHERE post_id = ?
            AND user_id = ?
        """, (post_id, user["user_id"])).fetchone()

        if existing_like:
            connection.execute("""
                DELETE FROM post_likes
                WHERE post_id = ?
                AND user_id = ?
            """, (post_id, user["user_id"]))

            liked = False

        else:
            connection.execute("""
                INSERT INTO post_likes (post_id, user_id)
                VALUES (?, ?)
            """, (post_id, user["user_id"]))

            liked = True

        connection.commit()

        like_count = connection.execute("""
            SELECT COUNT(*) AS total
            FROM post_likes
            WHERE post_id = ?
        """, (post_id,)).fetchone()["total"]

        return jsonify({
            "message": "Like updated successfully.",
            "liked_by_me": liked,
            "like_count": like_count
        }), 200

    except Exception as error:
        connection.rollback()
        print("Like error:", error)

        return jsonify({
            "error": "Could not update like."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - GET POST COMMENTS
# ==========================================

@app.route(
    "/api/community/posts/<int:post_id>/comments",
    methods=["GET"]
)
def get_community_comments(post_id):

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        post = connection.execute("""
            SELECT id
            FROM community_posts
            WHERE id = ?
        """, (post_id,)).fetchone()

        if not post:
            return jsonify({"error": "Post not found."}), 404

        comments = connection.execute("""
            SELECT
                c.id,
                c.post_id,
                c.user_id,
                u.username,
                c.content,
                c.created_at
            FROM post_comments c
            JOIN users u ON c.user_id = u.user_id
            WHERE c.post_id = ?
            ORDER BY c.created_at ASC, c.id ASC
        """, (post_id,)).fetchall()

        return jsonify({
            "comments": [dict(comment) for comment in comments]
        }), 200

    except Exception as error:
        print("Get comments error:", error)

        return jsonify({
            "error": "Could not load comments."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - ADD COMMENT
# ==========================================

@app.route(
    "/api/community/posts/<int:post_id>/comments",
    methods=["POST"]
)
def add_community_comment(post_id):

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request data."}), 400

    content = data.get("content", "")

    if not isinstance(content, str):
        return jsonify({"error": "Invalid comment."}), 400

    content = content.strip()

    if not content:
        return jsonify({"error": "Comment cannot be empty."}), 400

    if len(content) > 1000:
        return jsonify({
            "error": "Comment cannot exceed 1000 characters."
        }), 400

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        post = connection.execute("""
            SELECT id
            FROM community_posts
            WHERE id = ?
        """, (post_id,)).fetchone()

        if not post:
            return jsonify({"error": "Post not found."}), 404

        cursor = connection.execute("""
            INSERT INTO post_comments (
                post_id,
                user_id,
                content
            )
            VALUES (?, ?, ?)
        """, (post_id, user["user_id"], content))

        comment_id = cursor.lastrowid

        connection.commit()

        comment = connection.execute("""
            SELECT
                c.id,
                c.post_id,
                c.user_id,
                u.username,
                c.content,
                c.created_at
            FROM post_comments c
            JOIN users u ON c.user_id = u.user_id
            WHERE c.id = ?
        """, (comment_id,)).fetchone()

        comment_count = connection.execute("""
            SELECT COUNT(*) AS total
            FROM post_comments
            WHERE post_id = ?
        """, (post_id,)).fetchone()["total"]

        return jsonify({
            "message": "Comment added successfully.",
            "comment": dict(comment),
            "comment_count": comment_count
        }), 201

    except Exception as error:
        connection.rollback()
        print("Add comment error:", error)

        return jsonify({
            "error": "Could not add your comment."
        }), 500

    finally:
        connection.close()


# ==========================================
# COMMUNITY - DELETE OWN COMMENT
# ==========================================

@app.route(
    "/api/community/comments/<int:comment_id>",
    methods=["DELETE"]
)
def delete_community_comment(comment_id):

    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return unauthorized_response()

        result = connection.execute("""
            DELETE FROM post_comments
            WHERE id = ?
            AND user_id = ?
        """, (comment_id, user["user_id"]))

        if result.rowcount == 0:
            connection.rollback()

            return jsonify({
                "error": "Comment not found or you do not own this comment."
            }), 404

        connection.commit()

        return jsonify({
            "message": "Comment deleted successfully."
        }), 200

    except Exception as error:
        connection.rollback()
        print("Delete comment error:", error)

        return jsonify({
            "error": "Could not delete your comment."
        }), 500

    finally:
        connection.close()



@app.route("/", methods=["GET"])
def home():

    return jsonify({
        "status": "success",
        "message": "Achievo backend is running!"
    })


# ==========================================
# HEALTH CHECK
# ==========================================

@app.route("/health", methods=["GET"])
def health():

    try:

        response = requests.get(
            OLLAMA_TAGS_URL,
            timeout=5
        )

        response.raise_for_status()

        models = response.json().get("models", [])

        installed_models = [
            model.get("name", "")
            for model in models
        ]

        model_available = any(
            name == MODEL or name.startswith(MODEL + ":")
            for name in installed_models
        )

        return jsonify({
            "status": "success",
            "backend": "running",
            "ollama": "running",
            "ai_model": MODEL,
            "model_available": model_available,
            "installed_models": installed_models
        }), 200

    except requests.exceptions.RequestException:

        return jsonify({
            "status": "warning",
            "backend": "running",
            "ollama": "not running",
            "ai_model": MODEL,
            "model_available": False
        }), 503

# ==========================================
# TRACK ANALYSER API
# ==========================================


@app.route("/api/analytics", methods=["GET"])
def get_analytics():
    connection = get_db_connection()

    try:
        user = get_logged_in_user(connection)

        if not user:
            return jsonify({"error": "Please login first."}), 401

        user_id = user["user_id"]
        cursor = connection.cursor()

        # =====================================
        # INTERVIEW DATABASE MIGRATION
        # =====================================

        existing_columns = {
            row["name"]
            for row in cursor.execute(
                "PRAGMA table_info(interview_sessions)"
            ).fetchall()
        }

        new_columns = {
            "questions": "TEXT DEFAULT '[]'",
            "answers": "TEXT DEFAULT '[]'",
            "review": "TEXT DEFAULT '[]'",
            "status": "TEXT DEFAULT 'completed'"
        }

        for column, definition in new_columns.items():
            if column not in existing_columns:
                cursor.execute(
                    f"ALTER TABLE interview_sessions "
                    f"ADD COLUMN {column} {definition}"
                )

        connection.commit()

        # =====================================
        # MOCK TEST HISTORY
        # =====================================

        cursor.execute("""
            SELECT
                id,
                user_id,
                topic,
                level,
                score,
                correct_answers,
                total_questions,
                answers,
                created_at
            FROM mock_attempts
            WHERE user_id = ?
            ORDER BY created_at ASC
        """, (user_id,))

        mock_tests = [
            dict(row) for row in cursor.fetchall()
        ]

        # =====================================
        # INTERVIEW HISTORY
        # =====================================

        cursor.execute("""
            SELECT
                interview_id,
                category,
                difficulty,
                score,
                feedback,
                strengths,
                improvements,
                questions,
                answers,
                review,
                status,
                created_at
            FROM interview_sessions
            WHERE user_id = ?
              AND status = 'completed'
            ORDER BY created_at ASC
        """, (user_id,))

        interviews = [
            dict(row) for row in cursor.fetchall()
        ]

        # =====================================
        # TOPIC-WISE PERFORMANCE
        # =====================================

        topics = {}

        for item in mock_tests:
            topic = item.get("topic") or "General"
            score = float(item.get("score") or 0)

            if topic not in topics:
                topics[topic] = {
                    "total": 0,
                    "attempts": 0
                }

            topics[topic]["total"] += score
            topics[topic]["attempts"] += 1

        topic_performance = [
            {
                "topic": topic,
                "average_score": round(
                    data["total"] / data["attempts"]
                ),
                "attempts": data["attempts"]
            }
            for topic, data in topics.items()
        ]

        # =====================================
        # OVERALL ANALYTICS
        # =====================================

        all_scores = [
            float(item.get("score") or 0)
            for item in mock_tests + interviews
        ]

        total_attempts = len(all_scores)

        average_score = (
            round(sum(all_scores) / total_attempts)
            if total_attempts else 0
        )

        best_score = max(all_scores) if all_scores else 0

        # =====================================
        # RESPONSE
        # =====================================

        return jsonify({
            "analytics": {
                "mock_tests": mock_tests,
                "interviews": interviews,
                "total_mock_tests": len(mock_tests),
                "total_interviews": len(interviews),
                "total_attempts": total_attempts,
                "average_score": average_score,
                "best_score": best_score,
                "topic_performance": topic_performance
            }
        }), 200

    except Exception as e:
        print("Analytics error:", e)
        return jsonify({
            "error": "Unable to load analytics."
        }), 500

    finally:
        connection.close()


# ==========================================
# RUN SERVER
# ==========================================

if __name__ == "__main__":

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=True
    )
