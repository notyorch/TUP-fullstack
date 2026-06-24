FROM python:3.11-slim

WORKDIR /app

RUN pip install --no-cache-dir requests pydantic ollama openai

COPY tup-collector/tup_collector /app/tup_collector
COPY scripts/synthetic_collector.py /app/synthetic_collector.py
COPY scripts/server_collector.py /app/server_collector.py
COPY scripts/nvidia_collector.py /app/nvidia_collector.py

ENV PYTHONPATH=/app
ENV TUP_API=http://tup-manager:55000
ENV OLLAMA_ENDPOINT=http://tup-ollama:11434
ENV COLLECTOR_MODE=synthetic
ENV COLLECTOR_MODEL_ID=meta/llama-3.1-8b-instruct
ENV COLLECTOR_INTERVAL=10
ENV LOG_LEVEL=INFO
ENV NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1

CMD sh -c '\
  if [ "$COLLECTOR_MODE" = "server" ]; then \
    exec python server_collector.py; \
  elif [ "$COLLECTOR_MODE" = "nvidia" ]; then \
    exec python nvidia_collector.py; \
  else \
    exec python synthetic_collector.py; \
  fi'
