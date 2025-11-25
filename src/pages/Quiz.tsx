import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { AttemptIdentifier, FormWithQuestions, QuestionWithOptions } from "@/types/forms";
import { Loader2 } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import type { PostgrestError } from "@supabase/supabase-js";

type AnswerMap = Record<string, string | string[]>;

const getOptionKey = (option: QuestionWithOptions["question_options"][number]) => option.option_value || option.option_label;

const calculateQuestionMaxScore = (question: QuestionWithOptions) => {
  const hasOptionScores = question.question_options?.some((option) => (option.option_score ?? 0) > 0);
  if (!hasOptionScores) {
    return question.score ?? 0;
  }

  if (question.question_type === "single_choice") {
    return Math.max(...question.question_options.map((option) => option.option_score ?? 0));
  }

  if (question.question_type === "multi_choice") {
    return question.question_options.reduce((sum, option) => sum + Math.max(option.option_score ?? 0, 0), 0);
  }

  return question.score ?? 0;
};

const calculateAnswerScore = (question: QuestionWithOptions, answer: string | string[] | undefined, isCorrect: boolean) => {
  const hasOptionScores = question.question_options?.some((option) => (option.option_score ?? 0) > 0);

  if (!hasOptionScores) {
    return isCorrect ? question.score ?? 0 : 0;
  }

  if (question.question_type === "single_choice") {
    if (typeof answer !== "string") return 0;
    const selected = question.question_options.find((option) => getOptionKey(option) === answer);
    return selected?.option_score ?? 0;
  }

  if (question.question_type === "multi_choice") {
    if (!Array.isArray(answer) || answer.length === 0) return 0;
    return answer.reduce((sum, value) => {
      const option = question.question_options.find((opt) => getOptionKey(opt) === value);
      return sum + (option?.option_score ?? 0);
    }, 0);
  }

  return isCorrect ? question.score ?? 0 : 0;
};

const getAssessmentForScore = (form: FormWithQuestions, score: number) => {
  if (form.form_type !== "quiz" || !form.form_assessments?.length) return null;
  return (
    form.form_assessments.find((band) => {
      const min = band.min_score ?? 0;
      const max = band.max_score ?? min;
      return score >= min && score <= max;
    }) ?? null
  );
};

const metadataColumnKeywords = ["attempt_identifier_value", "attempt_source", "device_info"] as const;
const METADATA_SUPPORT_STORAGE_KEY = "form-responses-metadata-supported";

const readStoredMetadataSupport = (): boolean | null => {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(METADATA_SUPPORT_STORAGE_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return null;
  } catch {
    return null;
  }
};

const writeStoredMetadataSupport = (value: boolean) => {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    window.sessionStorage.setItem(METADATA_SUPPORT_STORAGE_KEY, value ? "true" : "false");
  } catch {
    // ignore storage errors
  }
};

const isMetadataColumnError = (error?: PostgrestError | null) => {
  if (!error) return false;
  if ((error as PostgrestError).code === "42703") return true;
  const haystack = `${error.message ?? ""} ${error.details ?? ""} ${(error as PostgrestError).hint ?? ""}`.toLowerCase();
  if (!haystack.trim()) return false;
  return metadataColumnKeywords.some((keyword) => haystack.includes(keyword));
};

let formResponsesMetadataSupported: boolean | null = readStoredMetadataSupport();
let metadataInsertProbeAttempted = false;

const Quiz = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormWithQuestions | null>(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [participant, setParticipant] = useState({ name: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [inactiveNotice, setInactiveNotice] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const fetchForm = async () => {
      if (!slug) return;
      setLoading(true);
      const { data, error } = await supabase
        .from("forms")
        .select(
          "id, title, description, thank_you_message, form_type, max_score, is_active, attempt_limit, attempt_identifier, score_threshold_percent, high_score_message, low_score_message, form_assessments(id, label, description, min_score, max_score, color, order_index), form_questions(id, question_text, question_type, is_required, score, order_index, help_text, question_options(id, option_label, option_value, is_correct, option_score, order_index))",
        )
        .eq("slug", slug)
        .single();

      if (error) {
        toast({ title: "Form unavailable", description: error.message, variant: "destructive" });
        setForm(null);
        setInactiveNotice(null);
      } else if (!(data as { is_active?: boolean }).is_active) {
        toast({
          title: "Form unavailable",
          description: "This form is currently inactive. Contact the organizer for a fresh link.",
          variant: "destructive",
        });
        setForm(null);
        setInactiveNotice("This form is paused right now. Please contact the organizer for the next available slot.");
      } else {
        const sortedQuestions = (data?.form_questions || [])
          .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
          .map((question) => ({
            ...question,
            question_options: (question.question_options || []).sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
          }));
        const sortedAssessments = (data?.form_assessments || []).sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
        setForm({ ...(data as FormWithQuestions), form_questions: sortedQuestions, form_assessments: sortedAssessments });
        setInactiveNotice(null);
      }
      setLoading(false);
    };

    fetchForm();
  }, [slug, toast]);

  const handleSingleChange = (questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleMultiToggle = (questionId: string, value: string) => {
    setAnswers((prev) => {
      const existing = Array.isArray(prev[questionId]) ? (prev[questionId] as string[]) : [];
      const next = existing.includes(value) ? existing.filter((item) => item !== value) : [...existing, value];
      return { ...prev, [questionId]: next };
    });
  };

  const maxScoreFromQuestions = useMemo(() => {
    if (!form || form.form_type !== "quiz") return 0;
    return form.form_questions.reduce((total, question) => total + calculateQuestionMaxScore(question), 0);
  }, [form]);

  const validateSubmission = () => {
    if (!participant.name.trim()) {
      toast({ title: "Name required", variant: "destructive" });
      return false;
    }
    if (!participant.email.trim() && !participant.phone.trim()) {
      toast({ title: "Contact detail required", description: "Provide an email or mobile number", variant: "destructive" });
      return false;
    }
    if (!form) return false;
    if (form.attempt_limit) {
      if (form.attempt_identifier === "email" && !participant.email.trim()) {
        toast({ title: "Email required", description: "This form restricts attempts by email", variant: "destructive" });
        return false;
      }
      if (form.attempt_identifier === "phone" && !participant.phone.trim()) {
        toast({ title: "Mobile required", description: "This form restricts attempts by mobile number", variant: "destructive" });
        return false;
      }
    }
    for (const question of form.form_questions) {
      if (!question.is_required) continue;
      const answer = answers[question.id];
      if (question.question_type === "multi_choice") {
        if (!Array.isArray(answer) || answer.length === 0) {
          toast({ title: "Missing answer", description: `Please answer: ${question.question_text}`, variant: "destructive" });
          return false;
        }
      } else if (!answer || (typeof answer === "string" && !answer.trim())) {
        toast({ title: "Missing answer", description: `Please answer: ${question.question_text}`, variant: "destructive" });
        return false;
      }
    }
    return true;
  };

  const checkAttemptLimit = async (): Promise<{ allowed: boolean; attempts: number }> => {
    if (!form || !form.attempt_limit) {
      return { allowed: true, attempts: 0 };
    }

    const identifier = form.attempt_identifier ?? "either";
    const email = participant.email.trim() || null;
    const phone = participant.phone.trim() || null;

    const { data, error } = await supabase.rpc("check_attempt_limit", {
      p_form_id: form.id,
      p_email: email,
      p_phone: phone,
      p_identifier: identifier,
    });

    if (error) {
      toast({ title: "Unable to verify attempts", description: error.message, variant: "destructive" });
      return { allowed: false, attempts: 0 };
    }

    const attempts = data ?? 0;

    if (attempts >= form.attempt_limit) {
      toast({ title: "Already submitted", description: "This contact has reached the attempt limit", variant: "destructive" });
      return { allowed: false, attempts };
    }

    return { allowed: true, attempts };
  };

  const computeCorrectness = (question: QuestionWithOptions, answer: string | string[] | undefined) => {
    if (!form || form.form_type !== "quiz") return { isCorrect: false };
    if (question.question_type === "single_choice") {
      const correct = question.question_options.find((option) => option.is_correct);
      const normalizedAnswer = typeof answer === "string" ? answer : "";
      return { isCorrect: !!correct && normalizedAnswer === (correct?.option_value || correct?.option_label) };
    }
    if (question.question_type === "multi_choice") {
      const correctValues = question.question_options
        .filter((option) => option.is_correct)
        .map((option) => option.option_value || option.option_label)
        .sort();
      const selected = Array.isArray(answer) ? [...answer].sort() : [];
      if (correctValues.length === 0) {
        return { isCorrect: false };
      }
      if (selected.length !== correctValues.length) {
        return { isCorrect: false };
      }
      const matches = correctValues.every((value, index) => value === selected[index]);
      return { isCorrect: matches };
    }
    return { isCorrect: false };
  };

  const handleSubmit = async () => {
    if (!form) return;
    if (!validateSubmission()) return;

    setSubmitting(true);
    const attemptCheck = await checkAttemptLimit();
    if (!attemptCheck.allowed) {
      setSubmitting(false);
      return;
    }
    const previousAttempts = attemptCheck.attempts;
    const normalizedEmail = participant.email.trim();
    const normalizedPhone = participant.phone.trim();
    const emailValue = normalizedEmail ? normalizedEmail : null;
    const phoneValue = normalizedPhone ? normalizedPhone : null;
    const attemptSource: AttemptIdentifier = form.attempt_identifier ?? "either";
    const attemptIdentifierValue =
      attemptSource === "email" ? emailValue : attemptSource === "phone" ? phoneValue : emailValue ?? phoneValue;

    let score = 0;
    const answersPayload: { question_id: string; answer_value: unknown; is_correct: boolean; response_id?: string }[] = [];

    for (const question of form.form_questions) {
      const answer = answers[question.id];
      const { isCorrect } = computeCorrectness(question, answer);
      if (form.form_type === "quiz") {
        score += calculateAnswerScore(question, answer, isCorrect);
      }

      answersPayload.push({
        question_id: question.id,
        answer_value: answer ?? (question.question_type === "multi_choice" ? [] : ""),
        is_correct: isCorrect,
      });
    }

    const matchedAssessment = form.form_type === "quiz" ? getAssessmentForScore(form, score) : null;
    const responseId = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : crypto.getRandomValues(new Uint32Array(4)).join("-");

    const deviceInfo = (() => {
      const info: Record<string, unknown> = {};
      if (typeof navigator !== "undefined") {
        info.userAgent = navigator.userAgent;
        info.language = navigator.language;
        info.platform = navigator.platform;
      }
      if (typeof window !== "undefined" && window.screen) {
        info.screen = {
          width: window.screen.width,
          height: window.screen.height,
          pixelRatio: window.devicePixelRatio ?? 1,
        };
      }
      if (typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (timezone) {
          info.timezone = timezone;
        }
      }
      return Object.keys(info).length > 0 ? info : null;
    })();

    const baseResponsePayload = {
      id: responseId,
      form_id: form.id,
      respondent_name: participant.name,
      respondent_email: participant.email || null,
      respondent_phone: participant.phone || null,
      score: form.form_type === "quiz" ? score : 0,
      max_score: form.form_type === "quiz" ? maxScoreFromQuestions : 0,
      assessment_id: matchedAssessment?.id ?? null,
      assessment_label: matchedAssessment?.label ?? null,
      assessment_description: matchedAssessment?.description ?? null,
    };

    const metadataPayload = {
      attempt_identifier_value: attemptIdentifierValue,
      attempt_source: attemptSource,
      device_info: deviceInfo,
    };

    const shouldAttemptMetadata = (() => {
      if (formResponsesMetadataSupported !== false) return true;
      if (!metadataInsertProbeAttempted) {
        metadataInsertProbeAttempted = true;
        return true;
      }
      return false;
    })();

    const buildPayload = (includeMetadata: boolean) => ({
      ...baseResponsePayload,
      ...(includeMetadata ? metadataPayload : {}),
    });

    const performInsert = async (includeMetadata: boolean) =>
      supabase.from("form_responses").insert(buildPayload(includeMetadata), { returning: "minimal" });

    let includeMetadata = shouldAttemptMetadata;
    let { error: insertError } = await performInsert(includeMetadata);

    if (insertError && includeMetadata && isMetadataColumnError(insertError)) {
      formResponsesMetadataSupported = false;
      writeStoredMetadataSupport(false);
      includeMetadata = false;
      ({ error: insertError } = await performInsert(false));
    } else if (!insertError && includeMetadata && formResponsesMetadataSupported !== true) {
      formResponsesMetadataSupported = true;
      metadataInsertProbeAttempted = false;
      writeStoredMetadataSupport(true);
    }

    if (insertError) {
      toast({ title: "Submission failed", description: insertError?.message ?? "Please try again", variant: "destructive" });
      setSubmitting(false);
      return;
    }

    if (answersPayload.length > 0) {
      const payloadWithResponse = answersPayload.map((item) => ({ ...item, response_id: responseId }));
      const { error: answersError } = await supabase.from("form_answers").insert(payloadWithResponse);
      if (answersError) {
        toast({ title: "Saved with warnings", description: "Answers failed to store", variant: "destructive" });
      }
    }

    const summaryScore = form.form_type === "quiz" ? score : 0;
    const summaryMax = form.form_type === "quiz" ? maxScoreFromQuestions : 0;
    const canRetake = !form.attempt_limit || previousAttempts + 1 < form.attempt_limit;

    try {
      const reviewCacheKey = `response-review-${responseId}`;
      const reviewData = {
        responseId,
        formId: form.id,
        slug,
        formTitle: form.title,
        formType: form.form_type,
        thankYouMessage: form.thank_you_message ?? null,
        assessmentLabel: matchedAssessment?.label ?? null,
        assessmentDescription: matchedAssessment?.description ?? null,
        assessmentColor: matchedAssessment?.color ?? null,
        canRetake,
        assessments: form.form_assessments ?? [],
        questions: form.form_questions,
        answers: answersPayload,
        participant,
        score: summaryScore,
        maxScore: summaryMax,
        submittedAt: new Date().toISOString(),
        scoreThresholdPercent: form.score_threshold_percent ?? null,
        highScoreMessage: form.high_score_message ?? null,
        lowScoreMessage: form.low_score_message ?? null,
      };
      sessionStorage.setItem(reviewCacheKey, JSON.stringify(reviewData));
    } catch (error) {
      console.error("Failed to persist review data", error);
    }

    setSubmitting(false);
    toast({ title: "Submitted", description: form.form_type === "quiz" ? "Score calculated" : "Thanks for your feedback" });

    if (slug) {
      const thankYouPath = `/forms/${slug}/thank-you`;
      const searchParams = new URLSearchParams();
      searchParams.set("responseId", responseId);

      navigate(`${thankYouPath}?${searchParams.toString()}`, {
        state: {
          formTitle: form.title,
          formType: form.form_type,
          score: summaryScore,
          maxScore: summaryMax,
          thankYouMessage: form.thank_you_message,
          assessmentLabel: matchedAssessment?.label,
          assessmentDescription: matchedAssessment?.description,
          assessmentColor: matchedAssessment?.color,
          canRetake,
          responseId,
          scoreThresholdPercent: form.score_threshold_percent ?? null,
          highScoreMessage: form.high_score_message ?? null,
          lowScoreMessage: form.low_score_message ?? null,
        },
      });
    }
  };

  const resetForm = () => {
    setAnswers({});
    setParticipant({ name: "", email: "", phone: "" });
  };

  if (loading) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!form) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-16 text-center space-y-3">
          <p className="text-2xl font-semibold">{inactiveNotice ? "Form unavailable" : "Form not found"}</p>
          <p className="text-muted-foreground">{inactiveNotice ?? "Check the link with the organizer."}</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <Card className="border-2">
            <CardHeader>
              <CardTitle>{form.title}</CardTitle>
              <CardDescription>{form.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Name *</Label>
                  <Input id="name" value={participant.name} onChange={(event) => setParticipant((prev) => ({ ...prev, name: event.target.value }))} placeholder="Jane Doe" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={participant.email} onChange={(event) => setParticipant((prev) => ({ ...prev, email: event.target.value }))} placeholder="you@example.com" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Mobile</Label>
                  <Input id="phone" value={participant.phone} onChange={(event) => setParticipant((prev) => ({ ...prev, phone: event.target.value }))} placeholder="+1 555 123 4567" />
                  <p className="text-xs text-muted-foreground">Provide email or mobile so we can share results.</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {form.form_questions.map((question, index) => (
            <Card key={question.id} className="border">
              <CardHeader>
                <CardTitle className="text-lg">
                  {index + 1}. {question.question_text}
                </CardTitle>
                {question.help_text && <CardDescription>{question.help_text}</CardDescription>}
                {question.is_required && <span className="text-xs text-primary mt-1">Mandatory</span>}
              </CardHeader>
              <CardContent className="space-y-3">
                {question.question_type === "single_choice" && (
                  <RadioGroup value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""} onValueChange={(value) => handleSingleChange(question.id, value)} className="space-y-3">
                    {question.question_options.map((option) => {
                      const value = option.option_value || option.option_label;
                      return (
                        <label key={option.id} className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer hover:bg-accent">
                          <RadioGroupItem value={value} id={`${question.id}-${option.id}`} />
                          <span>{option.option_label}</span>
                        </label>
                      );
                    })}
                  </RadioGroup>
                )}

                {question.question_type === "multi_choice" && (
                  <div className="space-y-2">
                    {question.question_options.map((option) => {
                      const value = option.option_value || option.option_label;
                      const selected = Array.isArray(answers[question.id]) ? (answers[question.id] as string[]).includes(value) : false;
                      return (
                        <label key={option.id} className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer hover:bg-accent">
                          <Checkbox checked={selected} onCheckedChange={() => handleMultiToggle(question.id, value)} />
                          <span>{option.option_label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {question.question_type === "short_text" && (
                  <Input value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""} onChange={(event) => handleSingleChange(question.id, event.target.value)} placeholder="Your answer" />
                )}

                {question.question_type === "long_text" && (
                  <Textarea value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""} onChange={(event) => handleSingleChange(question.id, event.target.value)} placeholder="Your answer" />
                )}
              </CardContent>
            </Card>
          ))}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
            <Button variant="outline" onClick={resetForm} disabled={submitting}>
              Reset
            </Button>
            <Button onClick={handleSubmit} disabled={submitting} className="gap-2">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Submit
            </Button>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Quiz;
