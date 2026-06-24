# tup-collector

Observability-only telemetry source for the TUP OSS SIEM.

## Modes

| Mode | Backend |
|------|---------|
| `synthetic` | fake telemetry |
| `nvidia` | NVIDIA NIM API (collector key + model) |
| `server` | Ollama local (`--profile ollama`) |

## NVIDIA collector (separate from judge)

The collector uses **its own** API key and model — not the judge's.

```bash
COLLECTOR_MODE=nvidia
COLLECTOR_MODEL_ID=meta/llama-3.1-8b-instruct
NVIDIA_COLLECTOR_API_KEY=nvapi-...
NVIDIA_COLLECTOR_MODEL=meta/llama-3.1-8b-instruct
NVIDIA_COLLECTOR_BASE_URL=https://integrate.api.nvidia.com/v1
```

Judge (in manager) uses `NVIDIA_JUDGE_API_KEY` + `NVIDIA_JUDGE_MODEL` separately.
