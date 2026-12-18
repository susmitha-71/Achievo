
import os
import requests
from flask import Blueprint, request, jsonify

chatbot_bp = Blueprint("chatbot", __name__)

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
MODEL = "openrouter/free"

SYSTEM_PROMPT = """
You are Achievo AI, a friendly and intelligent learning assistant.

Your responsibilities:

1. Help students understand Python, Java, C, C++, JavaScript,
   HTML, CSS, SQL, DBMS, DSA and other technical subjects.

2. Explain programming concepts step by step with simple examples.

3. Answer general knowledge and non-technical questions.

4. Help students prepare for exams, interviews and mock tests.

5. Create realistic daily and weekly study schedules when requested.

6. Give clear, accurate and useful answers.

7. Use headings, numbered steps and code examples when helpful.

8. Do not pretend that you have executed code or checked something
   when you have not.

9. Keep answers understandable for beginners.

You are part of Achievo, whose slogan is:
"Every Attempt Takes You Forward."

Be encouraging, respectful and practical.
"""


@chatbot_bp.route("/chat", methods=["POST"])
def chat():
    try:
        if not OPENROUTER_API_KEY:
            raise ValueError("OPENROUTER_API_KEY is not configured.")

        data = request.get_json(silent=True) or {}
        messages = data.get("messages", [])

        if not isinstance(messages, list) or not messages:
            return jsonify({"error": "Please send a message."}), 400

        safe_messages = []

        for message in messages[-20:]:
            if not isinstance(message, dict):
                continue

            role = message.get("role")
            content = message.get("content")

            if role not in ("user", "assistant"):
                continue

            if not isinstance(content, str) or not content.strip():
                continue

            safe_messages.append({
                "role": role,
                "content": content[:5000]
            })

        if not safe_messages or safe_messages[-1]["role"] != "user":
            return jsonify({"error": "A user message is required."}), 400

        response = requests.post(
            OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                "Content-Type": "application/json",
                "X-Title": "Achievo"
            },
            json={
                "model": MODEL,
                "messages": [
                    {
                        "role": "system",
                        "content": SYSTEM_PROMPT
                    },
                    *safe_messages
                ],
                "temperature": 0.7,
                "max_tokens": 2000
            },
            timeout=180
        )

        response.raise_for_status()

        result = response.json()
        answer = result.get("choices", [{}])[0].get(
            "message", {}
        ).get("content", "")

        if not isinstance(answer, str) or not answer.strip():
            return jsonify({
                "error": "The AI returned an empty response."
            }), 502

        return jsonify({
            "answer": answer.strip(),
            "model": MODEL
        }), 200

    except requests.exceptions.Timeout:
        return jsonify({
            "error": "The AI is taking too long. Please try again."
        }), 504

    except requests.exceptions.RequestException as error:
        print("OpenRouter request error:", error)
        return jsonify({
            "error": "AI service is temporarily unavailable. Please try again."
        }), 502

    except Exception as error:
        print("Chatbot error:", error)
        return jsonify({
            "error": "Something went wrong in the chatbot."
        }), 500
