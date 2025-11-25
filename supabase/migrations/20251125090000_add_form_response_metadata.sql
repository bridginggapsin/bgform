ALTER TABLE public.form_responses ADD COLUMN IF NOT EXISTS attempt_identifier_value TEXT;
ALTER TABLE public.form_responses ADD COLUMN IF NOT EXISTS attempt_source public.attempt_identifier;
ALTER TABLE public.form_responses ADD COLUMN IF NOT EXISTS device_info JSONB;
