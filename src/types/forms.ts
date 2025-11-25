import type { Tables } from "@/integrations/supabase/types";

export type FormRecord = Tables<"forms">;
export type FormQuestionRecord = Tables<"form_questions">;
export type QuestionOptionRecord = Tables<"question_options">;
export type FormResponseRecord = Tables<"form_responses">;
export type FormAnswerRecord = Tables<"form_answers">;
export type FormAssessmentRecord = Tables<"form_assessments">;

export type QuestionType = FormQuestionRecord["question_type"];
export type FormType = FormRecord["form_type"];
export type AttemptIdentifier = FormRecord["attempt_identifier"];

export interface QuestionWithOptions extends FormQuestionRecord {
  question_options: QuestionOptionRecord[];
}

export interface FormWithQuestions extends FormRecord {
  form_questions: QuestionWithOptions[];
  form_assessments?: FormAssessmentRecord[];
}

export interface QuestionDraft {
  id: string;
  question_text: string;
  question_type: QuestionType;
  is_required: boolean;
  score: number;
  help_text?: string;
  order_index: number;
  options: OptionDraft[];
}

export interface OptionDraft {
  id: string;
  option_label: string;
  option_value: string;
  is_correct: boolean;
  order_index: number;
  score: number;
}

export interface AssessmentDraft {
  id: string;
  label: string;
  description: string;
  min_score: number;
  max_score: number;
  color: string;
  order_index: number;
}
