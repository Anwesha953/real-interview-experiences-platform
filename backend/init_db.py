"""Create or upgrade the InterviewVault database (safe to run more than once)."""
from app import DB_PATH, init_db

if __name__ == "__main__":
    init_db()
    print(f"Database ready at {DB_PATH}")
