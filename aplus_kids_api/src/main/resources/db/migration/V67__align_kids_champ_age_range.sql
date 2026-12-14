-- Align persisted Kids Champ age range with the schema default (0-17) so younger children
-- (e.g. ages 0-3) and 17-year-olds are not blocked by stale 4-16 frontend fallback defaults.
UPDATE kids_champ_settings
SET minimum_age = 0,
    maximum_age = 17,
    updated_at = CURRENT_TIMESTAMP
WHERE id = 1;
