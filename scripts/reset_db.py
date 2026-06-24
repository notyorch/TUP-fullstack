#!/usr/bin/env python3
"""TUP DB reset — wipes events, alerts, and tagged_sessions.

Leaves model_registry, schema, and rule YAMLs untouched.
Use --yes to skip confirmation (for scripting).
"""
import argparse
import os
import sqlite3
import sys

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "tup-manager", "data", "tup.db")
TABLES_TO_WIPE = ["alerts", "tagged_sessions", "events"]  # FK-safe order


def main():
    parser = argparse.ArgumentParser(description="Reset TUP SQLite DB (events/alerts/tagged_sessions).")
    parser.add_argument("--yes", action="store_true", help="skip confirmation prompt")
    args = parser.parse_args()

    if not os.path.exists(DB_PATH):
        print(f"DB not found at {DB_PATH} — nothing to reset.")
        sys.exit(0)

    if not args.yes:
        confirm = input("This will DELETE all events, alerts, and tagged_sessions. Continue? [y/N] ")
        if confirm.strip().lower() not in ("y", "yes"):
            print("aborted.")
            sys.exit(1)

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    print("\n--- before ---")
    for t in TABLES_TO_WIPE + ["model_registry"]:
        try:
            c.execute(f"SELECT COUNT(*) FROM {t}")
            print(f"  {t}: {c.fetchone()[0]} rows")
        except sqlite3.OperationalError:
            print(f"  {t}: (table missing)")

    for t in TABLES_TO_WIPE:
        c.execute(f"DELETE FROM {t}")
        print(f"  wiped {t}: {c.rowcount} rows deleted")

    c.execute("DELETE FROM sqlite_sequence WHERE name IN ('events','alerts')")
    conn.commit()

    print("\n--- after ---")
    for t in TABLES_TO_WIPE + ["model_registry"]:
        c.execute(f"SELECT COUNT(*) FROM {t}")
        print(f"  {t}: {c.fetchone()[0]} rows")

    conn.close()
    print("\nDB reset complete. model_registry left untouched.")


if __name__ == "__main__":
    main()
