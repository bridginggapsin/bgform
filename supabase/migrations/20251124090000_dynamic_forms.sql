-- Dynamic forms & quiz support
CREATE TYPE public.form_kind AS ENUM ('quiz', 'feedback', 'form');
CREATE TYPE public.question_kind AS ENUM ('short_text', 'long_text', 'single_choice', 'multi_choice');

CREATE TABLE public.forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  form_type public.form_kind NOT NULL DEFAULT 'quiz',
  slug TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  max_score INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.form_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type public.question_kind NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT false,
  score INTEGER NOT NULL DEFAULT 0,
  order_index INTEGER NOT NULL DEFAULT 0,
  help_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.question_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.form_questions(id) ON DELETE CASCADE,
  option_label TEXT NOT NULL,
  option_value TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT false,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.form_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  respondent_name TEXT NOT NULL,
  respondent_email TEXT,
  respondent_phone TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.form_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id UUID NOT NULL REFERENCES public.form_responses(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.form_questions(id) ON DELETE CASCADE,
  answer_value JSONB NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.touch_forms_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_forms_updated_at
BEFORE UPDATE ON public.forms
FOR EACH ROW
EXECUTE FUNCTION public.touch_forms_updated_at();

ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Active forms readable by anyone"
  ON public.forms
  FOR SELECT
  TO public
  USING (is_active);

CREATE POLICY "Creators manage their forms"
  ON public.forms
  FOR ALL
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Creators can see inactive forms"
  ON public.forms
  FOR SELECT
  TO authenticated
  USING (auth.uid() = created_by);

CREATE POLICY "Anyone reads active questions"
  ON public.form_questions
  FOR SELECT
  TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.is_active = true
    )
  );

CREATE POLICY "Creators manage questions"
  ON public.form_questions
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

CREATE POLICY "Anyone reads active options"
  ON public.question_options
  FOR SELECT
  TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.form_questions q
      JOIN public.forms f ON f.id = q.form_id
      WHERE q.id = question_id AND f.is_active = true
    )
  );

CREATE POLICY "Creators manage options"
  ON public.question_options
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.form_questions q
      JOIN public.forms f ON f.id = q.form_id
      WHERE q.id = question_id AND f.created_by = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.form_questions q
      JOIN public.forms f ON f.id = q.form_id
      WHERE q.id = question_id AND f.created_by = auth.uid()
    )
  );

CREATE POLICY "Anyone can submit responses"
  ON public.form_responses
  FOR INSERT
  TO public
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.is_active = true
    )
  );

CREATE POLICY "Creators can read responses"
  ON public.form_responses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.created_by = auth.uid()
    )
  );

CREATE POLICY "Creators manage responses"
  ON public.form_responses
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.forms f
      WHERE f.id = form_id AND f.created_by = auth.uid()
    )
  );

CREATE POLICY "Anyone can submit answers"
  ON public.form_answers
  FOR INSERT
  TO public
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.form_responses r
      JOIN public.forms f ON f.id = r.form_id
      WHERE r.id = response_id AND f.is_active = true
    )
  );

CREATE POLICY "Creators can read answers"
  ON public.form_answers
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.form_responses r
      JOIN public.forms f ON f.id = r.form_id
      WHERE r.id = response_id AND f.created_by = auth.uid()
    )
  );

CREATE POLICY "Creators manage answers"
  ON public.form_answers
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.form_responses r
      JOIN public.forms f ON f.id = r.form_id
      WHERE r.id = response_id AND f.created_by = auth.uid()
    )
  );
