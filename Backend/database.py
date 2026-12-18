
import os
from pathlib import Path

import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv


# ==========================================
# DATABASE CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")


# ==========================================
# DATABASE CONNECTION WRAPPER
# ==========================================

class DatabaseConnection:

    def __init__(self, connection):
        self.connection = connection

    def cursor(self):
        return self.connection.cursor(
            cursor_factory=RealDictCursor
        )

    def execute(self, query, params=None):
        cursor = self.cursor()
        cursor.execute(
            query,
            params if params is not None else ()
        )
        return cursor

    def commit(self):
        self.connection.commit()

    def rollback(self):
        self.connection.rollback()

    def close(self):
        self.connection.close()


# ==========================================
# GET DATABASE CONNECTION
# ==========================================

def get_db_connection():

    if not DATABASE_URL:
        raise RuntimeError(
            "DATABASE_URL is missing. "
            "Please configure it in Backend/.env."
        )

    connection = psycopg2.connect(
        DATABASE_URL,
        sslmode="require"
    )

    return DatabaseConnection(connection)


# ==========================================
# INITIALIZE DATABASE
# ==========================================

def init_db():

    connection = get_db_connection()

    try:

        # ==================================
        # USERS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                user_id TEXT PRIMARY KEY,
                username TEXT,
                email TEXT UNIQUE,
                password_hash TEXT,
                bio TEXT DEFAULT '',
                avatar TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # ==================================
        # CHAT CONVERSATIONS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS chat_conversations (
                conversation_id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT 'New Chat',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # CHAT MESSAGES
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                message_id SERIAL PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL
                    CHECK (role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (conversation_id)
                    REFERENCES chat_conversations(conversation_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # MOCK TEST QUESTIONS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS questions (
                id SERIAL PRIMARY KEY,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                difficulty TEXT,
                question TEXT NOT NULL,
                options TEXT NOT NULL,
                answer TEXT NOT NULL,
                explanation TEXT
            )
        """)

        # ==================================
        # ACTIVE MOCK TESTS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS mock_tests (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                question_ids TEXT NOT NULL,
                submitted INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # MOCK TEST ATTEMPTS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS mock_attempts (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                score INTEGER DEFAULT 0,
                correct_answers INTEGER DEFAULT 0,
                total_questions INTEGER DEFAULT 0,
                answers TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # MOCK TEST ATTEMPT SUMMARY
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS mock_test_attempts (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                test_id TEXT,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                score INTEGER DEFAULT 0,
                total_questions INTEGER DEFAULT 0,
                correct_answers INTEGER DEFAULT 0,
                passed INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # MOCK TEST PROGRESS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS mock_progress (
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                unlocked_level INTEGER DEFAULT 1,

                PRIMARY KEY (user_id, topic),

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # MOCK INTERVIEW SESSIONS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS interview_sessions (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                interview_id TEXT UNIQUE,
                category TEXT,
                difficulty TEXT,
                score REAL DEFAULT 0,
                questions TEXT DEFAULT '[]',
                answers TEXT DEFAULT '[]',
                review TEXT DEFAULT '[]',
                strengths TEXT DEFAULT '[]',
                improvements TEXT DEFAULT '[]',
                feedback TEXT DEFAULT '',
                status TEXT DEFAULT 'completed',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # STUDY PLANNER
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS study_tasks (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                subject TEXT,
                task_date TEXT,
                start_time TEXT,
                end_time TEXT,
                priority TEXT DEFAULT 'Medium',
                status TEXT DEFAULT 'Pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # LEARNING PROGRESS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS learning_progress (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                feature TEXT NOT NULL,
                topic TEXT NOT NULL,
                completed INTEGER DEFAULT 0,
                total INTEGER DEFAULT 0,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                UNIQUE (user_id, feature, topic),

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # ACHIEVEMENTS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS achievements (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                achievement_name TEXT NOT NULL,
                description TEXT,
                category TEXT DEFAULT 'General',
                unlocked INTEGER DEFAULT 0,
                unlocked_at TIMESTAMP,

                UNIQUE (user_id, achievement_name),

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # COMMUNITY POSTS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS community_posts (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # POST LIKES
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS post_likes (
                id SERIAL PRIMARY KEY,
                post_id INTEGER NOT NULL,
                user_id TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                UNIQUE (post_id, user_id),

                FOREIGN KEY (post_id)
                    REFERENCES community_posts(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # POST COMMENTS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS post_comments (
                id SERIAL PRIMARY KEY,
                post_id INTEGER NOT NULL,
                user_id TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (post_id)
                    REFERENCES community_posts(id)
                    ON DELETE CASCADE,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # PERSONAL NOTES
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS personal_notes (
                id SERIAL PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                content TEXT,
                subject TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

                FOREIGN KEY (user_id)
                    REFERENCES users(user_id)
                    ON DELETE CASCADE
            )
        """)

        # ==================================
        # SCHEMA MIGRATIONS
        # ==================================

        connection.execute("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id SERIAL PRIMARY KEY,
                migration_name TEXT UNIQUE NOT NULL,
                applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # ==================================
        # SAFE COLUMN UPDATES
        # ==================================

        # Users
        connection.execute("""
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS password_hash TEXT
        """)

        connection.execute("""
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT ''
        """)

        connection.execute("""
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS avatar TEXT DEFAULT ''
        """)

        # Achievements
        connection.execute("""
            ALTER TABLE achievements
            ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'General'
        """)

        # Interview sessions
        interview_columns = {
            "questions": "TEXT DEFAULT '[]'",
            "answers": "TEXT DEFAULT '[]'",
            "review": "TEXT DEFAULT '[]'",
            "strengths": "TEXT DEFAULT '[]'",
            "improvements": "TEXT DEFAULT '[]'",
            "feedback": "TEXT DEFAULT ''",
            "status": "TEXT DEFAULT 'completed'"
        }

        for column, definition in interview_columns.items():

            connection.execute(f"""
                ALTER TABLE interview_sessions
                ADD COLUMN IF NOT EXISTS {column} {definition}
            """)

        # ==================================
        # INDEXES
        # ==================================

        indexes = [

            """
            CREATE INDEX IF NOT EXISTS idx_mock_user
            ON mock_attempts(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_mock_tests_user
            ON mock_tests(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_mock_progress_user
            ON mock_progress(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_interview_user
            ON interview_sessions(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_tasks_user
            ON study_tasks(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_chat_user
            ON chat_conversations(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_chat_messages
            ON chat_messages(conversation_id, created_at)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_posts_user
            ON community_posts(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_comments_post
            ON post_comments(post_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_notes_user
            ON personal_notes(user_id)
            """,

            """
            CREATE INDEX IF NOT EXISTS idx_questions_topic_level
            ON questions(topic, level)
            """
        ]

        for statement in indexes:
            connection.execute(statement)

        connection.commit()

        print("Achievo PostgreSQL database initialized successfully!")

    except Exception as error:

        connection.rollback()

        print("Database initialization error:", error)

        raise

    finally:
        connection.close()


# ==========================================
# RUN DATABASE INITIALIZATION
# ==========================================

if __name__ == "__main__":
    init_db()
