
import json
import os
import re
import uuid
from contextlib import contextmanager

import requests
from flask import Blueprint, jsonify, request, session

from database import get_db_connection


# -----------------------------------------
# OPENROUTER CONFIGURATION
# -----------------------------------------

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = "openrouter/free"
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")

mock_bp = Blueprint("mocktest", __name__)


# -----------------------------------------
# MOCK TEST SETTINGS
# -----------------------------------------

QUESTIONS_PER_LEVEL = 10
TOTAL_LEVELS = 10
PASS_MARK = 80

TOPICS = [
    {"name": "Python", "icon": "🐍", "category": "Programming"},
    {"name": "Java", "icon": "☕", "category": "Programming"},
    {"name": "C", "icon": "💻", "category": "Programming"},
    {"name": "JavaScript", "icon": "⚡", "category": "Programming"},
    {"name": "HTML & CSS", "icon": "🎨", "category": "Web Development"},
    {"name": "SQL", "icon": "🗄️", "category": "Database"},
    {"name": "DSA", "icon": "🧠", "category": "Computer Science"},
    {"name": "Aptitude", "icon": "🔢", "category": "Placement Preparation"}
]


# -----------------------------------------
# DATABASE CONNECTION
# -----------------------------------------

@contextmanager
def get_db():
    db = get_db_connection()

    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# -----------------------------------------
# AUTHENTICATION
# -----------------------------------------

def get_current_user_id():
    user_id = session.get("user_id")

    if not user_id:
        return None

    return str(user_id)


def login_required():
    user_id = get_current_user_id()

    if not user_id:
        return None, (
            jsonify({"error": "Please sign in to continue."}),
            401
        )

    return user_id, None


# -----------------------------------------
# QUESTION GENERATION
# -----------------------------------------

def get_difficulty(level):
    if level <= 3:
        return "Easy"

    if level <= 7:
        return "Medium"

    return "Hard"


def clean_json(content):
    if not isinstance(content, str) or not content.strip():
        raise ValueError("AI returned empty question content.")

    content = content.strip()

    content = re.sub(
        r"^```(?:json)?\s*",
        "",
        content,
        flags=re.IGNORECASE
    )

    content = re.sub(r"\s*```$", "", content)

    start = content.find("{")
    end = content.rfind("}")

    if start == -1 or end == -1:
        raise ValueError("AI did not return valid JSON.")

    try:
        return json.loads(content[start:end + 1])
    except json.JSONDecodeError as error:
        raise ValueError(
            f"AI returned invalid JSON: {error}"
        ) from error


def generate_questions(topic, level):
    difficulty = get_difficulty(level)

    prompt = f"""
Create exactly 10 original multiple-choice questions for a student mock test.

Topic: {topic}
Level: {level} out of 10
Difficulty: {difficulty}

Rules:
1. Every question must be relevant to the topic.
2. Every question must have exactly four options.
3. Only one option must be correct.
4. Questions must be technically accurate.
5. Do not repeat questions.
6. Match the difficulty to the requested level.
7. Give a short explanation for every answer.
8. Do not include markdown or text outside the JSON.

Return this exact JSON structure:

{{
  "questions": [
    {{
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": "Correct option exactly as written",
      "explanation": "Short explanation"
    }}
  ]
}}
"""

    if not OPENROUTER_API_KEY:
        raise ValueError("OPENROUTER_API_KEY is not configured.")

    response = requests.post(
        OPENROUTER_URL,
        headers={
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json",
            "X-Title": "Achievo"
        },
        json={
            "model": OPENROUTER_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an accurate educational question "
                        "generator. Return only valid JSON."
                    )
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            "temperature": 0.3,
            "max_tokens": 5000
        },
        timeout=180
    )

    response.raise_for_status()

    data = response.json()

    # OpenRouter response validation
    choices = data.get("choices") or []

    if not choices:
        raise ValueError(
            f"OpenRouter returned no choices: "
            f"{data.get('error', data)}"
        )

    message = choices[0].get("message") or {}
    content = message.get("content")

    if not isinstance(content, str) or not content.strip():
        raise ValueError(
            "OpenRouter returned empty question content."
        )

    # Convert AI response into JSON
    result = clean_json(content)

    if not isinstance(result, dict):
        raise ValueError("AI returned an invalid question structure.")

    generated = result.get("questions", [])

    if not isinstance(generated, list):
        raise ValueError("AI returned an invalid questions list.")

    valid_questions = []

    for item in generated:

        if not isinstance(item, dict):
            continue

        question = item.get("question")
        options = item.get("options")
        answer = item.get("answer")
        explanation = item.get("explanation", "")

        if not isinstance(question, str) or not question.strip():
            continue

        if not isinstance(options, list) or len(options) != 4:
            continue

        if not all(
            isinstance(option, str) and option.strip()
            for option in options
        ):
            continue

        if not isinstance(answer, str) or answer not in options:
            continue

        valid_questions.append({
            "question": question.strip(),
            "options": options,
            "answer": answer,
            "explanation": (
                explanation.strip()
                if isinstance(explanation, str)
                else ""
            )
        })

    if len(valid_questions) < QUESTIONS_PER_LEVEL:
        raise ValueError(
            f"AI generated only {len(valid_questions)} "
            f"valid questions. Please try generating this level again."
        )

    return valid_questions[:QUESTIONS_PER_LEVEL]


# -----------------------------------------
# ENSURE QUESTIONS EXIST
# -----------------------------------------

def ensure_questions(topic, level):

    with get_db() as db:
        rows = db.execute(
            """
            SELECT * FROM questions
            WHERE topic = %s AND level = %s
            ORDER BY id
            LIMIT %s
            """,
            (topic, level, QUESTIONS_PER_LEVEL)
        ).fetchall()

    if len(rows) >= QUESTIONS_PER_LEVEL:
        return [dict(row) for row in rows]

    generated = generate_questions(topic, level)
    difficulty = get_difficulty(level)

    with get_db() as db:

        for item in generated:
            db.execute(
                """
                INSERT INTO questions
                (topic, level, difficulty, question, options, answer, explanation)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    topic,
                    level,
                    difficulty,
                    item["question"],
                    json.dumps(item["options"]),
                    item["answer"],
                    item["explanation"]
                )
            )

        rows = db.execute(
            """
            SELECT * FROM questions
            WHERE topic = %s AND level = %s
            ORDER BY id DESC
            LIMIT %s
            """,
            (topic, level, QUESTIONS_PER_LEVEL)
        ).fetchall()

    return [dict(row) for row in reversed(rows)]


def public_question(row):
    return {
        "id": row["id"],
        "question": row["question"],
        "options": json.loads(row["options"])
    }


# -----------------------------------------
# USER PROGRESS
# -----------------------------------------

def get_unlocked_level(db, user_id, topic):
    row = db.execute(
        """
        SELECT unlocked_level
        FROM mock_progress
        WHERE user_id = %s AND topic = %s
        """,
        (user_id, topic)
    ).fetchone()

    return row["unlocked_level"] if row else 1


def get_best_score(db, user_id, topic, level):
    row = db.execute(
        """
        SELECT MAX(score) AS best_score
        FROM mock_attempts
        WHERE user_id = %s AND topic = %s AND level = %s
        """,
        (user_id, topic, level)
    ).fetchone()

    return (
        row["best_score"]
        if row and row["best_score"] is not None
        else None
    )


# -----------------------------------------
# TOPICS
# -----------------------------------------

@mock_bp.route("/api/mock/topics", methods=["GET"])
def get_topics():
    return jsonify({
        "topics": TOPICS,
        "levels_per_topic": TOTAL_LEVELS,
        "questions_per_level": QUESTIONS_PER_LEVEL,
        "pass_mark": PASS_MARK
    })


# -----------------------------------------
# USER PROGRESS
# -----------------------------------------

@mock_bp.route("/api/mock/progress", methods=["GET"])
def get_progress():
    user_id, error = login_required()

    if error:
        return error

    result = {}

    with get_db() as db:

        for topic_item in TOPICS:
            topic = topic_item["name"]
            unlocked = get_unlocked_level(db, user_id, topic)

            attempts = db.execute(
                """
                SELECT level,
                       MAX(score) AS best_score,
                       COUNT(*) AS attempts
                FROM mock_attempts
                WHERE user_id = %s AND topic = %s
                GROUP BY level
                """,
                (user_id, topic)
            ).fetchall()

            scores = {}

            for row in attempts:
                best_score = row["best_score"]

                scores[str(row["level"])] = {
                    "best_score": best_score,
                    "attempts": row["attempts"],
                    "passed": best_score >= PASS_MARK,
                    "attempt_again": best_score < PASS_MARK
                }

            result[topic] = {
                "unlocked_level": unlocked,
                "scores": scores
            }

    return jsonify({"progress": result})


# -----------------------------------------
# START TEST
# -----------------------------------------

@mock_bp.route("/api/mock/start", methods=["POST"])
def start_test():
    user_id, error = login_required()

    if error:
        return error

    data = request.get_json() or {}

    topic = data.get("topic")
    level = data.get("level")

    if topic not in [item["name"] for item in TOPICS]:
        return jsonify({"error": "Invalid topic."}), 400

    if (
        isinstance(level, bool)
        or not isinstance(level, int)
        or not 1 <= level <= TOTAL_LEVELS
    ):
        return jsonify({"error": "Invalid level."}), 400

    try:

        with get_db() as db:
            unlocked = get_unlocked_level(db, user_id, topic)

            if level > unlocked:
                return jsonify({
                    "error": (
                        "This level is locked. "
                        "Complete the previous level first."
                    )
                }), 403

            if level < unlocked:
                return jsonify({
                    "error": "You have already passed this level.",
                    "attempt_again": False
                }), 403

            best_score = get_best_score(
                db, user_id, topic, level
            )

            if best_score is not None and best_score >= PASS_MARK:
                return jsonify({
                    "error": "You have already passed this level.",
                    "attempt_again": False,
                    "best_score": best_score
                }), 403

        rows = ensure_questions(topic, level)

        test_id = str(uuid.uuid4())
        question_ids = [row["id"] for row in rows]

        with get_db() as db:
            db.execute(
                """
                INSERT INTO mock_tests
                (id, user_id, topic, level, question_ids)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (
                    test_id,
                    user_id,
                    topic,
                    level,
                    json.dumps(question_ids)
                )
            )

        return jsonify({
            "test_id": test_id,
            "topic": topic,
            "level": level,
            "difficulty": get_difficulty(level),
            "total_questions": QUESTIONS_PER_LEVEL,
            "questions": [
                public_question(row) for row in rows
            ]
        })

    except requests.exceptions.HTTPError as error:
        print("OpenRouter HTTP error:", error)

        if error.response is not None:
            print("OpenRouter response:", error.response.text[:2000])

        return jsonify({
            "error": (
                "AI service returned an error. "
                "Please try again."
            )
        }), 502

    except requests.exceptions.ConnectionError as error:
        print("OpenRouter connection error:", error)

        return jsonify({
            "error": (
                "AI service is temporarily unreachable. "
                "Please try again."
            )
        }), 503

    except requests.exceptions.Timeout:
        return jsonify({
            "error": (
                "Question generation took too long. "
                "Please try again."
            )
        }), 504

    except requests.exceptions.RequestException as error:
        print("OpenRouter request error:", error)

        return jsonify({
            "error": "AI service request failed. Please try again."
        }), 502

    except Exception as error:
        print("Mock test generation error:", error)

        return jsonify({
            "error": (
                "Unable to start the mock test. "
                "Please try again."
            )
        }), 500


# -----------------------------------------
# SUBMIT TEST
# -----------------------------------------

@mock_bp.route("/api/mock/submit", methods=["POST"])
def submit_test():
    user_id, error = login_required()

    if error:
        return error

    data = request.get_json() or {}

    test_id = str(data.get("test_id", "")).strip()
    submitted_answers = data.get("answers", [])

    if not test_id or not isinstance(submitted_answers, list):
        return jsonify({"error": "Invalid submission."}), 400

    try:

        with get_db() as db:
            test = db.execute(
                """
                SELECT *
                FROM mock_tests
                WHERE id = %s AND user_id = %s
                FOR UPDATE
                """,
                (test_id, user_id)
            ).fetchone()

            if not test:
                return jsonify({"error": "Test not found."}), 404

            if test["submitted"]:
                return jsonify({
                    "error": "This test was already submitted."
                }), 409

            question_ids = json.loads(test["question_ids"])

            if len(submitted_answers) != len(question_ids):
                return jsonify({
                    "error": (
                        "Please answer all questions before submitting."
                    )
                }), 400

            answer_map = {}

            for item in submitted_answers:

                if not isinstance(item, dict):
                    return jsonify({
                        "error": "Invalid answer format."
                    }), 400

                try:
                    question_id = int(item.get("question_id"))
                except (TypeError, ValueError):
                    return jsonify({
                        "error": "Invalid question ID."
                    }), 400

                selected = item.get("selected")

                if question_id in answer_map:
                    return jsonify({
                        "error": "Duplicate question answer."
                    }), 400

                if not isinstance(selected, str):
                    return jsonify({
                        "error": "Invalid selected answer."
                    }), 400

                answer_map[question_id] = selected

            if set(answer_map.keys()) != set(question_ids):
                return jsonify({
                    "error": "Answers do not match this test."
                }), 400

            placeholders = ",".join(
                "%s" for _ in question_ids
            )

            rows = db.execute(
                f"""
                SELECT *
                FROM questions
                WHERE id IN ({placeholders})
                """,
                tuple(question_ids)
            ).fetchall()

            question_map = {
                row["id"]: dict(row)
                for row in rows
            }

            if len(question_map) != len(question_ids):
                return jsonify({
                    "error": "Some test questions are unavailable."
                }), 500

            review = []
            correct_count = 0

            for question_id in question_ids:
                question = question_map[question_id]
                selected = answer_map[question_id]
                options = json.loads(question["options"])

                if selected not in options:
                    return jsonify({
                        "error": "An answer is not a valid option."
                    }), 400

                correct = selected == question["answer"]

                if correct:
                    correct_count += 1

                review.append({
                    "question_id": question_id,
                    "question": question["question"],
                    "selected": selected,
                    "correct_answer": question["answer"],
                    "correct": correct,
                    "explanation": question["explanation"]
                })

            total = len(question_ids)
            score = round((correct_count / total) * 100)
            passed = score >= PASS_MARK

            topic = test["topic"]
            level = test["level"]

            unlocked = get_unlocked_level(
                db, user_id, topic
            )

            new_unlocked = unlocked

            if (
                passed
                and level == unlocked
                and unlocked < TOTAL_LEVELS
            ):
                new_unlocked = unlocked + 1

            db.execute(
                """
                INSERT INTO mock_attempts
                (user_id, topic, level, score, correct_answers,
                 total_questions, answers)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    user_id,
                    topic,
                    level,
                    score,
                    correct_count,
                    total,
                    json.dumps(review)
                )
            )

            db.execute(
                """
                INSERT INTO mock_test_attempts
                (user_id, test_id, topic, level, score,
                 total_questions, correct_answers, passed)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    user_id,
                    test_id,
                    topic,
                    level,
                    score,
                    total,
                    correct_count,
                    1 if passed else 0
                )
            )

            updated = db.execute(
                """
                UPDATE mock_tests
                SET submitted = 1
                WHERE id = %s AND user_id = %s AND submitted = 0
                """,
                (test_id, user_id)
            )

            if updated.rowcount != 1:
                raise RuntimeError(
                    "Test submission could not be completed."
                )

            db.execute(
                """
                INSERT INTO mock_progress
                (user_id, topic, unlocked_level)
                VALUES (%s, %s, %s)
                ON CONFLICT(user_id, topic)
                DO UPDATE SET unlocked_level =
                    GREATEST(
                        mock_progress.unlocked_level,
                        EXCLUDED.unlocked_level
                    )
                """,
                (user_id, topic, new_unlocked)
            )

        return jsonify({
            "score": score,
            "correct_answers": correct_count,
            "total_questions": total,
            "passed": passed,
            "pass_mark": PASS_MARK,
            "attempt_again": not passed,
            "unlocked_level": new_unlocked,
            "message": (
                "Congratulations! You passed this level."
                if passed
                else (
                    "You scored below 80%. "
                    "You can attempt this level again."
                )
            ),
            "review": review
        })

    except Exception as error:
        print("Mock test submission error:", error)

        return jsonify({
            "error": "Unable to submit the test. Please try again."
        }), 500


# -----------------------------------------
# USER TEST HISTORY
# -----------------------------------------

@mock_bp.route("/api/mock/history", methods=["GET"])
def get_history():
    user_id, error = login_required()

    if error:
        return error

    with get_db() as db:
        rows = db.execute(
            """
            SELECT id, topic, level, score, correct_answers,
                   total_questions, created_at
            FROM mock_attempts
            WHERE user_id = %s
            ORDER BY id DESC
            LIMIT 100
            """,
            (user_id,)
        ).fetchall()

    history = []

    for row in rows:
        item = dict(row)
        item["passed"] = item["score"] >= PASS_MARK
        item["attempt_again"] = not item["passed"]
        history.append(item)

    return jsonify({"history": history})
