
from flask import Blueprint, request, jsonify
import requests

chatbot_bp = Blueprint("chatbot", __name__)

# Ollama configuration
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
MODEL = "llama3.2:3b"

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
        data = request.get_json(silent=True) or {}
        messages = data.get("messages", [])

        if not isinstance(messages, list) or not messages:
            return jsonify({"error": "Please send a message."}), 400

        # Validate and limit conversation history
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

        payload = {
            "model": MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": SYSTEM_PROMPT
                },
                *safe_messages
            ],
            "stream": False,
            "options": {
                "temperature": 0.7
            }
        }

        response = requests.post(
            OLLAMA_URL,
            json=payload,
            timeout=300
        )

        response.raise_for_status()

        result = response.json()
        answer = result.get("message", {}).get("content", "").strip()

        if not answer:
            return jsonify({
                "error": "The AI returned an empty response."
            }), 502

        return jsonify({
            "answer": answer,
            "model": MODEL
        }), 200

    except requests.exceptions.ConnectionError:
        return jsonify({
            "error": "Ollama is not running. Open Ollama and try again."
        }), 503

    except requests.exceptions.Timeout:
        return jsonify({
            "error": "The AI is taking too long. Please try again."
        }), 504

    except requests.exceptions.RequestException as error:
        return jsonify({
            "error": f"Ollama request failed: {str(error)}"
        }), 502

    except Exception as error:
        print("Chatbot error:", error)
        return jsonify({
            "error": "Something went wrong in the chatbot."
        }), 500
