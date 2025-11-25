DO $$
BEGIN
  CREATE TYPE public.attempt_identifier AS ENUM ('email', 'phone', 'either');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.form_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  min_score INTEGER NOT NULL,
  max_score INTEGER NOT NULL,
  label TEXT NOT NULL,
  description TEXT,
  color TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.forms
  ADD COLUMN IF NOT EXISTS attempt_limit INTEGER,
  ADD COLUMN IF NOT EXISTS attempt_identifier public.attempt_identifier NOT NULL DEFAULT 'either';

ALTER TABLE public.form_responses
  ADD COLUMN IF NOT EXISTS assessment_id UUID REFERENCES public.form_assessments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assessment_label TEXT,
  ADD COLUMN IF NOT EXISTS assessment_description TEXT;

ALTER TABLE public.form_assessments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads active assessments" ON public.form_assessments;
CREATE POLICY "Anyone reads active assessments"
  ON public.form_assessments
  FOR SELECT
  TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.is_active = true
    )
  );

DROP POLICY IF EXISTS "Creators manage assessments" ON public.form_assessments;
CREATE POLICY "Creators manage assessments"
  ON public.form_assessments
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.created_by = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.created_by = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.check_attempt_limit(
  p_form_id UUID,
  p_email TEXT,
  p_phone TEXT,
  p_identifier public.attempt_identifier
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public AS $$
DECLARE
  attempt_count INTEGER := 0;
BEGIN
  IF p_form_id IS NULL THEN
    RETURN 0;
  END IF;

  SELECT COUNT(*)
    INTO attempt_count
    FROM public.form_responses r
   WHERE r.form_id = p_form_id
     AND (
       (p_identifier = 'email' AND p_email IS NOT NULL AND r.respondent_email = p_email)
       OR (p_identifier = 'phone' AND p_phone IS NOT NULL AND r.respondent_phone = p_phone)
       OR (p_identifier = 'either' AND (
         (p_email IS NOT NULL AND r.respondent_email = p_email)
         OR (p_phone IS NOT NULL AND r.respondent_phone = p_phone)
       ))
     );

  RETURN attempt_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_attempt_limit(UUID, TEXT, TEXT, public.attempt_identifier) TO anon, authenticated;
