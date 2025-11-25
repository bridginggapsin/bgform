import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft } from "lucide-react";
import type { QuestionWithOptions } from "@/types/forms";

type StoredAnswer = {
  question_id: string;
  answer_value: unknown;
  is_correct: boolean;
};

type StoredReview = {
  responseId: string;
  formTitle: string;
  formType: string;
  questions: QuestionWithOptions[];
  answers: StoredAnswer[];
  participant: { name: string; email: string; phone: string };
  score: number;
  maxScore: number;
  submittedAt: string;
};

const CACHE_PREFIX = "response-review-";

const getOptionKey = (option: QuestionWithOptions["question_options"][number]) => option.option_value || option.option_label;

const normalizeAnswerValue = (value: unknown): string | string[] | null => {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    return value.map((entry) => (typeof entry === "string" ? entry : String(entry)));
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).map((entry) => (typeof entry === "string" ? entry : String(entry)));
  }
  return typeof value === "string" ? value : String(value);
};

const ViewAnswers = () => {
  const { slug, responseId } = useParams<{ slug: string; responseId: string }>();
  const navigate = useNavigate();
  const [review, setReview] = useState<StoredReview | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!responseId) {
      setLoaded(true);
      return;
    }

    const cacheKey = `${CACHE_PREFIX}${responseId}`;
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as StoredReview;
        setReview(parsed);
      } catch (error) {
        console.error("Unable to parse stored review", error);
        sessionStorage.removeItem(cacheKey);
      }
    }
    setLoaded(true);
  }, [responseId]);

  const answersMap = useMemo(() => {
    if (!review) return {} as Record<string, { value: string | string[] | null; isCorrect: boolean }>;
    return review.answers.reduce((acc, entry) => {
      acc[entry.question_id] = {
        value: normalizeAnswerValue(entry.answer_value),
        isCorrect: !!entry.is_correct,
      };
      return acc;
    }, {} as Record<string, { value: string | string[] | null; isCorrect: boolean }>);
  }, [review]);

  const formatAnswer = (question: QuestionWithOptions, answer: { value: string | string[] | null } | undefined) => {
    if (!answer || answer.value === null) {
      return "No answer provided";
    }

    if (question.question_type === "multi_choice") {
      if (!Array.isArray(answer.value) || answer.value.length === 0) {
        return "No answer provided";
      }
      const labels = answer.value.map((selected) => {
        const option = question.question_options.find((opt) => getOptionKey(opt) === selected);
        return option?.option_label ?? selected;
      });
      return labels.join(", ");
    }

    if (question.question_type === "single_choice") {
      const value = Array.isArray(answer.value) ? answer.value[0] : answer.value;
      const option = question.question_options.find((opt) => getOptionKey(opt) === value);
      return option?.option_label ?? (typeof value === "string" ? value : "No answer provided");
    }

    return Array.isArray(answer.value) ? answer.value.join(", ") : answer.value;
  };

  const summaryStats = useMemo(() => {
    if (!review || review.formType !== "quiz" || review.maxScore === 0) return null;
    const pct = Math.round((review.score / review.maxScore) * 100);
    return { score: review.score, max: review.maxScore, pct };
  }, [review]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (slug) {
      navigate(`/forms/${slug}/thank-you`);
    } else {
      navigate("/");
    }
  };

  if (!loaded) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-16 text-center">
          <p className="text-muted-foreground">Preparing your answers...</p>
        </div>
      </Layout>
    );
  }

  if (!review || !responseId) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-16 text-center space-y-4">
          <p className="text-xl font-semibold">Answers unavailable</p>
          <p className="text-muted-foreground">We could not load the submission details for this link.</p>
          <Button onClick={handleBack}>Go Back</Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container mx-auto px-4 py-12 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Submission for</p>
            <h1 className="text-3xl font-bold">{review.formTitle}</h1>
            <p className="text-muted-foreground">Here are the answers you submitted. Editing is disabled.</p>
          </div>
          <Button onClick={handleBack} variant="outline" className="gap-2 self-start md:self-auto">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        </div>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="text-lg">Participant</CardTitle>
            <CardDescription>{review.participant.name || "Anonymous"}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="font-medium">{review.participant.email || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Mobile</p>
              <p className="font-medium">{review.participant.phone || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Submitted</p>
              <p className="font-medium">{new Date(review.submittedAt).toLocaleString()}</p>
            </div>
          </CardContent>
          {summaryStats ? (
            <>
              <Separator />
              <CardContent className="grid gap-6 md:grid-cols-3 text-center">
                <div>
                  <p className="text-sm text-muted-foreground">Score</p>
                  <p className="text-2xl font-bold">{summaryStats.score}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total</p>
                  <p className="text-2xl font-bold">{summaryStats.max}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Percentage</p>
                  <p className="text-2xl font-bold">{summaryStats.pct}%</p>
                </div>
              </CardContent>
            </>
          ) : null}
        </Card>

        <div className="space-y-4">
          {review.questions.map((question, index) => {
            const answer = answersMap[question.id];
            const answerText = formatAnswer(question, answer);
            const showCorrectness = review.formType === "quiz" && question.question_type !== "short_text" && question.question_type !== "long_text";
            return (
              <Card key={question.id} className="border">
                <CardHeader>
                  <CardTitle className="text-lg">
                    {index + 1}. {question.question_text}
                  </CardTitle>
                  {question.help_text ? <CardDescription>{question.help_text}</CardDescription> : null}
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-xs text-muted-foreground">Your answer</p>
                  <p className="text-base font-medium break-words">{answerText}</p>
                  {showCorrectness && answer ? (
                    <p className={`text-sm font-semibold ${answer.isCorrect ? "text-green-600" : "text-red-600"}`}>
                      {answer.isCorrect ? "Marked correct" : "Marked incorrect"}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </Layout>
  );
};

export default ViewAnswers;
