#!/usr/bin/env python3
"""TUP registry seeder — registers known models into model_registry via the API.

Idempotent: skips models that are already registered (409).
Run: python scripts/seed_registry.py
"""
import json
import os
import urllib.request as urlreq

MANAGER = os.environ.get("TUP_API", "http://localhost:55000").rstrip("/") + "/api/v1/models/registry"

SEED_MODELS = [
    {
        "provider": "ollama",
        "model_id": "qwen2.5-coder:3b",
        "endpoint_url": "http://localhost:11434",
        "nickname": "Qwen Coder 3B",
        "description": "Code-focused Qwen model, 3B params. Primary dev model.",
        "tags": ["coding", "local", "ollama"],
    },
    {
        "provider": "ollama",
        "model_id": "llama3.2:3b",
        "endpoint_url": "http://localhost:11434",
        "nickname": "Llama 3.2 3B",
        "description": "Meta Llama 3.2, 3B params. General-purpose assistant.",
        "tags": ["general", "local", "ollama"],
    },
    {
        "provider": "ollama",
        "model_id": "mistral:7b",
        "endpoint_url": "http://localhost:11434",
        "nickname": "Mistral 7B",
        "description": "Mistral 7B instruct model. Strong reasoning baseline.",
        "tags": ["reasoning", "local", "ollama"],
    },
    {
        "provider": "ollama",
        "model_id": "deepseek-r1:1.5b",
        "endpoint_url": "http://localhost:11434",
        "nickname": "DeepSeek R1 1.5B",
        "description": "DeepSeek R1 reasoning model, 1.5B params. Lightweight chain-of-thought.",
        "tags": ["reasoning", "local", "ollama"],
    },
]


def main():
    created = 0
    skipped = 0
    failed = 0

    for model in SEED_MODELS:
        payload = json.dumps(model).encode()
        req = urlreq.Request(
            MANAGER,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urlreq.urlopen(req, timeout=5) as resp:
                body = json.loads(resp.read())
                print(f"  [OK]   {model['provider']}/{model['model_id']} id={body.get('id')} key={body.get('canonical_key','')[:40]}")
                created += 1
        except urlreq.HTTPError as e:
            if e.code == 409:
                print(f"  [SKIP] {model['provider']}/{model['model_id']} already registered")
                skipped += 1
            else:
                detail = e.read().decode()[:120]
                print(f"  [FAIL] {model['provider']}/{model['model_id']} HTTP {e.code}: {detail}")
                failed += 1
        except Exception as e:
            print(f"  [FAIL] {model['provider']}/{model['model_id']} {e}")
            failed += 1

    print(f"\nseed complete: {created} created, {skipped} skipped, {failed} failed")

    try:
        with urlreq.urlopen("http://localhost:55000/api/v1/models/registry", timeout=3) as resp:
            rows = json.loads(resp.read())
            print(f"registry now has {len(rows)} model(s):")
            for r in rows:
                print(f"  - id={r['id']} {r['provider']}/{r['model_id']} nick={r.get('nickname','')}")
    except Exception as e:
        print(f"could not verify registry: {e}")


if __name__ == "__main__":
    main()
