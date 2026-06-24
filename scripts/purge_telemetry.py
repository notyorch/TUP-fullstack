#!/usr/bin/env python3
"""Remove telemetry from tup.db while keeping auth and deployed model registry."""

import os
import sqlite3
import sys

DB_PATH = os.environ.get(
    "TUP_DB_PATH",
    os.path.join(os.path.dirname(__file__), "..", "tup-manager", "data", "tup.db"),
)

TELEMETRY_TABLES = ("iocs", "alerts", "events", "tagged_sessions")


def main() -> None:
    if not os.path.isfile(DB_PATH):
        print(f"No database at {DB_PATH}", file=sys.stderr)
        sys.exit(1)

    conn = sqlite3.connect(DB_PATH)
    try:
        cur = conn.cursor()
        counts = {}
        for table in TELEMETRY_TABLES:
            cur.execute(f"SELECT COUNT(*) FROM {table}")
            counts[table] = cur.fetchone()[0]
        for table in TELEMETRY_TABLES:
            cur.execute(f"DELETE FROM {table}")
        conn.commit()

        cur.execute("SELECT COUNT(*) FROM users")
        users = cur.fetchone()[0]
        cur.execute("SELECT COUNT(*) FROM model_registry")
        registry = cur.fetchone()[0]
    finally:
        conn.close()

    print("Telemetry purged (users + model registry kept):")
    for table, n in counts.items():
        print(f"  {table}: {n} rows deleted")
    print(f"  users: {users} kept")
    print(f"  model_registry: {registry} kept")


if __name__ == "__main__":
    main()
