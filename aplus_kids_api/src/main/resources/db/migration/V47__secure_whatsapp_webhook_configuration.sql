ALTER TABLE kids_champ_whatsapp_config
    ADD COLUMN IF NOT EXISTS webhook_verify_token_encrypted TEXT,
    ADD COLUMN IF NOT EXISTS app_secret_encrypted TEXT;
