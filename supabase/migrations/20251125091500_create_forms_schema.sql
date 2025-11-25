-- Ensure required extensions exist for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create enums if they do not exist yet
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attempt_identifier') THEN
    CREATE TYPE public.attempt_identifier AS ENUM ('email', 'phone', 'either');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'form_kind') THEN
    CREATE TYPE public.form_kind AS ENUM ('quiz', 'feedback', 'form');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'question_kind') THEN
    CREATE TYPE public.question_kind AS ENUM ('short_text', 'long_text', 'single_choice', 'multi_choice');
  END IF;
END$$;

-- Forms store top-level configuration and metadata
CREATE TABLE IF NOT EXISTS public.forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  thank_you_message TEXT,
  form_type public.form_kind NOT NULL DEFAULT 'quiz',
  max_score INTEGER NOT NULL DEFAULT 0,
  attempt_identifier public.attempt_identifier NOT NULL DEFAULT 'either',
  attempt_limit INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Questions linked to a form
CREATE TABLE IF NOT EXISTS public.form_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type public.question_kind NOT NULL,
  help_text TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Options per question when applicable
CREATE TABLE IF NOT EXISTS public.question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.form_questions(id) ON DELETE CASCADE,
  option_label TEXT NOT NULL,
  option_value TEXT NOT NULL,
  option_score INTEGER NOT NULL DEFAULT 0,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Score bands / assessments per form
CREATE TABLE IF NOT EXISTS public.form_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  description TEXT,
  color TEXT,
  min_score INTEGER NOT NULL,
  max_score INTEGER NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Responses captured from participants
CREATE TABLE IF NOT EXISTS public.form_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  respondent_name TEXT NOT NULL,
  respondent_email TEXT,
  respondent_phone TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 0,
  assessment_id UUID REFERENCES public.form_assessments(id) ON DELETE SET NULL,
  assessment_label TEXT,
  assessment_description TEXT,
  assessment_color TEXT,
  attempt_source public.attempt_identifier,
  attempt_identifier_value TEXT,
  device_info JSONB,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Answers linked to a response + question pair
CREATE TABLE IF NOT EXISTS public.form_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id UUID NOT NULL REFERENCES public.form_responses(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.form_questions(id) ON DELETE CASCADE,
  answer_value JSONB NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (response_id, question_id)
);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_forms_slug ON public.forms(slug);
CREATE INDEX IF NOT EXISTS idx_form_questions_form ON public.form_questions(form_id, order_index);
CREATE INDEX IF NOT EXISTS idx_question_options_question ON public.question_options(question_id, order_index);
CREATE INDEX IF NOT EXISTS idx_form_assessments_form ON public.form_assessments(form_id, order_index);
CREATE INDEX IF NOT EXISTS idx_form_responses_form_submitted ON public.form_responses(form_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_form_answers_response ON public.form_answers(response_id);

-- Enable Row-Level Security
ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_answers ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Anyone can view active forms" ON public.forms;
CREATE POLICY "Anyone can view active forms"
  ON public.forms
  FOR SELECT
  USING (is_active);

DROP POLICY IF EXISTS "Admins can manage forms" ON public.forms;
CREATE POLICY "Admins can manage forms"
  ON public.forms
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can view published questions" ON public.form_questions;
CREATE POLICY "Anyone can view published questions"
  ON public.form_questions
  FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_id AND f.is_active));

DROP POLICY IF EXISTS "Admins can manage questions" ON public.form_questions;
CREATE POLICY "Admins can manage questions"
  ON public.form_questions
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can view published options" ON public.question_options;
CREATE POLICY "Anyone can view published options"
  ON public.question_options
  FOR SELECT
  USING (EXISTS (
    SELECT 1
    FROM public.form_questions fq
    JOIN public.forms f ON f.id = fq.form_id
    WHERE fq.id = question_id AND f.is_active
  ));

DROP POLICY IF EXISTS "Admins can manage options" ON public.question_options;
CREATE POLICY "Admins can manage options"
  ON public.question_options
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can view published assessments" ON public.form_assessments;
CREATE POLICY "Anyone can view published assessments"
  ON public.form_assessments
  FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_id AND f.is_active));

DROP POLICY IF EXISTS "Admins can manage assessments" ON public.form_assessments;
CREATE POLICY "Admins can manage assessments"
  ON public.form_assessments
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Participants can submit responses" ON public.form_responses;
CREATE POLICY "Participants can submit responses"
  ON public.form_responses
  FOR INSERT
  TO public
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can view responses" ON public.form_responses;
CREATE POLICY "Admins can view responses"
  ON public.form_responses
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can manage responses" ON public.form_responses;
CREATE POLICY "Admins can manage responses"
  ON public.form_responses
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Participants can submit answers" ON public.form_answers;
CREATE POLICY "Participants can submit answers"
  ON public.form_answers
  FOR INSERT
  TO public
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can view answers" ON public.form_answers;
CREATE POLICY "Admins can view answers"
  ON public.form_answers
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can manage answers" ON public.form_answers;
CREATE POLICY "Admins can manage answers"
  ON public.form_answers
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Function to check attempt limits for throttling
CREATE OR REPLACE FUNCTION public.check_attempt_limit(
  p_form_id UUID,
  p_email TEXT,
  p_phone TEXT,
  p_identifier public.attempt_identifier
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  attempts INTEGER := 0;
BEGIN
  IF p_identifier = 'email' THEN
    SELECT COUNT(*) INTO attempts
    FROM public.form_responses
    WHERE form_id = p_form_id AND respondent_email = p_email;
  ELSIF p_identifier = 'phone' THEN
    SELECT COUNT(*) INTO attempts
    FROM public.form_responses
    WHERE form_id = p_form_id AND respondent_phone = p_phone;
  ELSE
    SELECT COUNT(*) INTO attempts
    FROM public.form_responses
    WHERE form_id = p_form_id AND (
      (p_email IS NOT NULL AND respondent_email = p_email) OR
      (p_phone IS NOT NULL AND respondent_phone = p_phone)
    );
  END IF;

  RETURN COALESCE(attempts, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_attempt_limit(UUID, TEXT, TEXT, public.attempt_identifier) TO anon, authenticated;
