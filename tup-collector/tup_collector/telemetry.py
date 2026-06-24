import os


def collector_telemetry_enabled() -> bool:
    return str(os.getenv("COLLECTOR_TELEMETRY_ENABLED", "false")).lower() in (
        "1",
        "true",
        "yes",
        "on",
    )
