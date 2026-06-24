FROM python:3.11-slim

WORKDIR /app

COPY tup-manager/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY tup-manager/tup_manager /app/tup_manager

# Overwrite the dev symlinks with the real detection-engine sources (read-only motor).
COPY tup-detection/tup-manager/tup_manager/benign_guard.py \
     tup-detection/tup-manager/tup_manager/detection_engine.py \
     tup-detection/tup-manager/tup_manager/ensemble_classifier.py \
     tup-detection/tup-manager/tup_manager/injection_classifier.py \
     tup-detection/tup-manager/tup_manager/nvidia_judge_engine.py \
     tup-detection/tup-manager/tup_manager/prompt_segments.py \
     tup-detection/tup-manager/tup_manager/rules_engine.py \
     tup-detection/tup-manager/tup_manager/text_normalize.py \
     /app/tup_manager/

RUN mkdir -p /app/data

EXPOSE 55000

CMD ["uvicorn", "tup_manager.main:app", "--host", "0.0.0.0", "--port", "55000"]
