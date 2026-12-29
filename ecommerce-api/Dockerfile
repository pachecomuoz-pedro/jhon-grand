# Imagen ÚNICA del backend: la usan todas las tiendas (cada una con su .env y su base de datos).
FROM python:3.12-slim AS build
ENV PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends build-essential pkg-config default-libmysqlclient-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /wheels
COPY requirements.txt requirements-prod.txt ./
RUN pip wheel --wheel-dir /wheels -r requirements-prod.txt

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN apt-get update && apt-get install -y --no-install-recommends libmariadb3 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 app
WORKDIR /app
COPY --from=build /wheels /wheels
COPY requirements.txt requirements-prod.txt ./
RUN pip install --no-index --find-links=/wheels -r requirements-prod.txt && rm -rf /wheels
COPY . .
# Los estáticos del admin de Django se juntan al construir la imagen (no hace falta base de datos).
RUN SECRET_KEY=build-only python manage.py collectstatic --noinput \
    && mkdir -p /app/media /app/private && chown -R app:app /app/media /app/private /app/staticfiles \
    && sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh
USER app
EXPOSE 8000
ENTRYPOINT ["/app/docker-entrypoint.sh"]
