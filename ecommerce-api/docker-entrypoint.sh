#!/bin/sh
# Al arrancar: migra la base de esta tienda, sincroniza roles y levanta el servidor.
set -e
python manage.py migrate --noinput
python manage.py create_roles
exec gunicorn config.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "${WEB_CONCURRENCY:-3}" \
    --timeout 60 \
    --access-logfile -
