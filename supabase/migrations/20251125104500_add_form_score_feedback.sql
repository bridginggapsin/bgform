ALTER TABLE public.forms
  ADD COLUMN IF NOT EXISTS score_threshold_percent INTEGER CHECK (score_threshold_percent BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS high_score_message TEXT,
  ADD COLUMN IF NOT EXISTS low_score_message TEXT;
