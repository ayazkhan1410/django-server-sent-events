# ========================
# base image
# ========================
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

# ========================
# dependencies
# ========================
COPY requirements/ requirements/
RUN pip install --no-cache-dir -r requirements/requirements.txt
COPY . .
EXPOSE 8000

# ========================
# start
# uvicorn because SSE
# ========================
CMD python manage.py migrate --noinput \
 && uvicorn config.asgi:application \
    --host 0.0.0.0 \
    --port 8000 \
    --reload \
    --reload-dir apps \
    --reload-dir config \
    --timeout-graceful-shutdown 1
