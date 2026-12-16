#!/usr/bin/env bash
# Exit immediately if a command exits with a non-zero status
set -o errexit

echo "=== [1/3] Installing backend dependencies ==="
python -m pip install --upgrade pip
pip install -r requirements.txt

echo "=== [2/3] Collecting production static files (WhiteNoise) ==="
python manage.py collectstatic --noinput

echo "=== [3/3] Running database migrations ==="
python manage.py migrate --noinput

if [ -n "$DEMO_ACCOUNTS_PASSWORD" ]; then
    echo "=== Adding demonstration data if the database is empty ==="
    python manage.py seed_demo_data --if-empty --password "$DEMO_ACCOUNTS_PASSWORD"
fi

echo "=== Render build completed successfully ==="

