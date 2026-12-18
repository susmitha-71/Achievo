
import sqlite3

db = sqlite3.connect("achievo.db")
db.row_factory = sqlite3.Row

print("\n--- USERS ---")
for row in db.execute("SELECT user_id, username, email FROM users"):
    print(dict(row))

print("\n--- MOCK ATTEMPTS ---")
for row in db.execute("""
    SELECT id, user_id, topic, score, created_at
    FROM mock_attempts
"""):
    print(dict(row))

print("\n--- MOCK TEST ATTEMPTS ---")
for row in db.execute("""
    SELECT id, user_id, topic, score, created_at
    FROM mock_test_attempts
"""):
    print(dict(row))

db.close()
