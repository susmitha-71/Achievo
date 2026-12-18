
import getpass

from database import get_db_connection
from werkzeug.security import generate_password_hash

email = "susmitha.u71@gmail.com"

password = getpass.getpass("Enter your new password: ")
confirm = getpass.getpass("Confirm your new password: ")

if len(password) < 8:
    print("Password must contain at least 8 characters.")

elif password != confirm:
    print("Passwords do not match.")

else:
    connection = get_db_connection()

    try:
        user = connection.execute(
            "SELECT user_id FROM users WHERE email = ?",
            (email,)
        ).fetchone()

        if not user:
            print("Account not found.")
        else:
            password_hash = generate_password_hash(password)

            connection.execute(
                "UPDATE users SET password_hash = ? WHERE email = ?",
                (password_hash, email)
            )

            connection.commit()
            print("Password reset successfully!")

    finally:
        connection.close()
