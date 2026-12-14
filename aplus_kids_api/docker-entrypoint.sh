#!/bin/sh
set -eu
# Read runtime-mounted secrets; never pass passwords as JVM command-line arguments.
export DB_PASSWORD="$(cat /run/secrets/db_password)"
export JWT_SECRET="$(cat /run/secrets/jwt_secret)"
if [ -s /run/secrets/smtp_password ]; then export MAIL_PASSWORD="$(cat /run/secrets/smtp_password)"; fi
if [ -s /run/secrets/whatsapp_encryption_secret ]; then export WHATSAPP_ENCRYPTION_SECRET="$(cat /run/secrets/whatsapp_encryption_secret)"; fi
if [ -s /run/secrets/whatsapp_access_token ]; then export WHATSAPP_ACCESS_TOKEN="$(cat /run/secrets/whatsapp_access_token)"; fi
if [ -s /run/secrets/whatsapp_webhook_verify_token ]; then export WHATSAPP_WEBHOOK_VERIFY_TOKEN="$(cat /run/secrets/whatsapp_webhook_verify_token)"; fi
if [ -s /run/secrets/whatsapp_app_secret ]; then export WHATSAPP_APP_SECRET="$(cat /run/secrets/whatsapp_app_secret)"; fi
if [ -s /run/secrets/youtube_encryption_key ]; then export YOUTUBE_ENCRYPTION_KEY="$(cat /run/secrets/youtube_encryption_key)"; fi
if [ -s /run/secrets/mail_encryption_key ]; then export MAIL_ENCRYPTION_KEY="$(cat /run/secrets/mail_encryption_key)"; fi
exec java -jar /app/app.jar "$@"
