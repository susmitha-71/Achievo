
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "achievo.db"
OLD_MOCK_DATABASE_PATH = BASE_DIR / "mocktest.db"


def get_db_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def migrate_old_mock_database(connection):
    """Copy old mock-test data without modifying mocktest.db."""

    if not OLD_MOCK_DATABASE_PATH.exists():
        print("No old mocktest.db found. Migration skipped.")
        return

    already_migrated = connection.execute(
        "SELECT 1 FROM schema_migrations WHERE migration_name = ?",
        ("mocktest_db_to_achievo_db_v1",)
    ).fetchone()

    if already_migrated:
        print("Mock-test migration already completed.")
        return

    old_db = sqlite3.connect(
        f"file:{OLD_MOCK_DATABASE_PATH}?mode=ro",
        uri=True
    )
    old_db.row_factory = sqlite3.Row

    try:
        old_tables = {
            row["name"]
            for row in old_db.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            ).fetchall()
        }

        existing_users = {
            row["user_id"]
            for row in connection.execute(
                "SELECT user_id FROM users"
            ).fetchall()
        }

        # Migrate shared question bank.
        if "questions" in old_tables:
            for row in old_db.execute("SELECT * FROM questions").fetchall():
                connection.execute(
                    """
                    INSERT OR IGNORE INTO questions
                    (id, topic, level, difficulty, question,
                     options, answer, explanation)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["id"],
                        row["topic"],
                        row["level"],
                        row["difficulty"],
                        row["question"],
                        row["options"],
                        row["answer"],
                        row["explanation"]
                    )
                )

        # Migrate active test sessions.
        if "mock_tests" in old_tables:
            copied = 0
            skipped = 0

            for row in old_db.execute("SELECT * FROM mock_tests").fetchall():
                if row["user_id"] not in existing_users:
                    skipped += 1
                    continue

                connection.execute(
                    """
                    INSERT OR IGNORE INTO mock_tests
                    (id, user_id, topic, level, question_ids,
                     submitted, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["id"],
                        row["user_id"],
                        row["topic"],
                        row["level"],
                        row["question_ids"],
                        row["submitted"],
                        row["created_at"]
                    )
                )
                copied += 1

            print(f"Old test sessions copied: {copied}")
            if skipped:
                print(f"Test sessions skipped (unknown users): {skipped}")

        # Migrate attempts and retain detailed answer reviews.
        if "mock_attempts" in old_tables:
            copied = 0
            skipped = 0

            for row in old_db.execute("SELECT * FROM mock_attempts").fetchall():
                if row["user_id"] not in existing_users:
                    skipped += 1
                    continue

                connection.execute(
                    """
                    INSERT OR IGNORE INTO mock_attempts
                    (id, user_id, topic, level, score,
                     correct_answers, total_questions, answers, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["id"],
                        row["user_id"],
                        row["topic"],
                        row["level"],
                        row["score"],
                        row["correct_answers"],
                        row["total_questions"],
                        row["answers"],
                        row["created_at"]
                    )
                )

                # Keep the older summary table populated too.
                connection.execute(
                    """
                    INSERT OR IGNORE INTO mock_test_attempts
                    (user_id, test_id, topic, level, score,
                     total_questions, correct_answers, passed, created_at)
                    VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["user_id"],
                        row["topic"],
                        row["level"],
                        row["score"],
                        row["total_questions"],
                        row["correct_answers"],
                        1 if row["score"] >= 80 else 0,
                        row["created_at"]
                    )
                )
                copied += 1

            print(f"Old attempts copied: {copied}")
            if skipped:
                print(f"Attempts skipped (unknown users): {skipped}")

        # Migrate unlocked levels.
        if "mock_progress" in old_tables:
            for row in old_db.execute("SELECT * FROM mock_progress").fetchall():
                if row["user_id"] not in existing_users:
                    continue

                connection.execute(
                    """
                    INSERT INTO mock_progress
                    (user_id, topic, unlocked_level)
                    VALUES (?, ?, ?)
                    ON CONFLICT(user_id, topic)
                    DO UPDATE SET unlocked_level =
                        MAX(unlocked_level, excluded.unlocked_level)
                    """,
                    (
                        row["user_id"],
                        row["topic"],
                        row["unlocked_level"]
                    )
                )

        connection.execute(
            """
            INSERT INTO schema_migrations (migration_name)
            VALUES (?)
            """,
            ("mocktest_db_to_achievo_db_v1",)
        )

        print("Mock-test migration completed.")
        print("Original mocktest.db is preserved as backup.")

    finally:
        old_db.close()


def init_db():
    connection = get_db_connection()

    try:
        cursor = connection.cursor()

        # USERS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                user_id TEXT PRIMARY KEY,
                username TEXT,
                email TEXT UNIQUE,
                password_hash TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        user_columns = {
            row["name"]
            for row in cursor.execute("PRAGMA table_info(users)").fetchall()
        }

        if "password_hash" not in user_columns:
            cursor.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")

        # CHAT
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_conversations (
                conversation_id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT 'New Chat',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                message_id INTEGER PRIMARY KEY AUTOINCREMENT,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(conversation_id)
                    REFERENCES chat_conversations(conversation_id)
                    ON DELETE CASCADE
            )
        """)

        # SHARED MOCK-TEST QUESTIONS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                difficulty TEXT,
                question TEXT NOT NULL,
                options TEXT NOT NULL,
                answer TEXT NOT NULL,
                explanation TEXT
            )
        """)

        # ACTIVE MOCK TESTS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS mock_tests (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                question_ids TEXT NOT NULL,
                submitted INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # DETAILED MOCK TEST HISTORY
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS mock_attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                score INTEGER DEFAULT 0,
                correct_answers INTEGER DEFAULT 0,
                total_questions INTEGER DEFAULT 0,
                answers TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # COMPATIBILITY SUMMARY TABLE
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS mock_test_attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                test_id TEXT,
                topic TEXT NOT NULL,
                level INTEGER NOT NULL,
                score INTEGER DEFAULT 0,
                total_questions INTEGER DEFAULT 0,
                correct_answers INTEGER DEFAULT 0,
                passed BOOLEAN DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # MOCK TEST PROGRESS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS mock_progress (
                user_id TEXT NOT NULL,
                topic TEXT NOT NULL,
                unlocked_level INTEGER DEFAULT 1,
                PRIMARY KEY(user_id, topic),
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # INTERVIEW HISTORY
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS interview_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                interview_id TEXT,
                category TEXT,
                difficulty TEXT,
                score REAL DEFAULT 0,
                feedback TEXT,
                strengths TEXT,
                improvements TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # STUDY PLANNER
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS study_tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # LEARNING PROGRESS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS learning_progress (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                feature TEXT NOT NULL,
                topic TEXT NOT NULL,
                completed INTEGER DEFAULT 0,
                total INTEGER DEFAULT 0,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id, feature, topic),
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # ACHIEVEMENTS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS achievements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                achievement_name TEXT NOT NULL,
                description TEXT,
                unlocked INTEGER DEFAULT 0,
                unlocked_at TIMESTAMP,
                UNIQUE(user_id, achievement_name),
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # COMMUNITY POSTS
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS community_posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS post_likes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                user_id TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(post_id, user_id),
                FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS post_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                user_id TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # PRIVATE NOTES
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS personal_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                content TEXT,
                subject TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # MIGRATION TRACKING
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                migration_name TEXT UNIQUE NOT NULL,
                applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # INDEXES
        indexes = [
            "CREATE INDEX IF NOT EXISTS idx_mock_user ON mock_attempts(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_mock_tests_user ON mock_tests(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_mock_progress_user ON mock_progress(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_interview_user ON interview_sessions(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_tasks_user ON study_tasks(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_conversations(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_chat_messages ON chat_messages(conversation_id, created_at)",
            "CREATE INDEX IF NOT EXISTS idx_posts_user ON community_posts(user_id)",
            "CREATE INDEX IF NOT EXISTS idx_comments_post ON post_comments(post_id)",
            "CREATE INDEX IF NOT EXISTS idx_notes_user ON personal_notes(user_id)"
        ]

        for statement in indexes:
            cursor.execute(statement)

        connection.commit()

        migrate_old_mock_database(connection)
        connection.commit()

        print("Achievo database initialized successfully!")

    except Exception as error:
        connection.rollback()
        print("Database error:", error)
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    init_db()
