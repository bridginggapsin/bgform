import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Trophy, FileText } from "lucide-react";

const SCORE_THRESHOLD_PERCENT = Number(import.meta.env.VITE_SCORE_THRESHOLD_PERCENT ?? 70);
const HIGH_SCORE_MESSAGE =
  import.meta.env.VITE_HIGH_SCORE_MESSAGE?.trim() || "Fantastic work! You’re on the right track—keep it up.";
const LOW_SCORE_MESSAGE =
  import.meta.env.VITE_LOW_SCORE_MESSAGE?.trim() ||
  "We’d love to help you improve. Contact our coaching desk at +1 (800) 555-0199 for personalized support.";

type ThankYouState = {
  formTitle?: string;
  formType?: string;
  score?: number;
  maxScore?: number;
  thankYouMessage?: string | null;
  assessmentLabel?: string | null;
  assessmentDescription?: string | null;
  assessmentColor?: string | null;
  canRetake?: boolean;
  responseId?: string;
  scoreThresholdPercent?: number | null;
  highScoreMessage?: string | null;
  lowScoreMessage?: string | null;
};

type CachedAssessment = {
  label?: string | null;
  description?: string | null;
  color?: string | null;
  min_score?: number | null;
  max_score?: number | null;
};

const findAssessmentFromCache = (assessments: CachedAssessment[] | undefined, score: number | undefined) => {
  if (!assessments || assessments.length === 0) return null;
  if (typeof score !== "number") return null;
  return (
    assessments.find((band) => {
      const min = typeof band.min_score === "number" ? band.min_score : 0;
      const max = typeof band.max_score === "number" ? band.max_score : min;
      return score >= min && score <= max;
    }) ?? null
  );
};

const ThankYou = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { slug } = useParams<{ slug: string }>();
  const state = (location.state as ThankYouState | null) ?? null;
  const [cachedState, setCachedState] = useState<ThankYouState | null>(state);
  const searchParams = new URLSearchParams(location.search);
  const responseIdFromQuery = searchParams.get("responseId") ?? undefined;

  useEffect(() => {
    if (state) {
      setCachedState(state);
      return;
    }
    if (!responseIdFromQuery) return;
    const cacheKey = `response-review-${responseIdFromQuery}`;
    const cached = sessionStorage.getItem(cacheKey);
    if (!cached) return;
    try {
      const parsed = JSON.parse(cached) as {
        formTitle?: string;
        formType?: string;
        thankYouMessage?: string | null;
        score?: number;
        maxScore?: number;
        assessmentLabel?: string | null;
        assessmentDescription?: string | null;
        assessmentColor?: string | null;
        canRetake?: boolean;
        assessments?: CachedAssessment[];
        scoreThresholdPercent?: number | null;
        highScoreMessage?: string | null;
        lowScoreMessage?: string | null;
      };
      const matchedBand = parsed.assessmentLabel ? null : findAssessmentFromCache(parsed.assessments, parsed.score);
      setCachedState({
        formTitle: parsed.formTitle,
        formType: parsed.formType,
        thankYouMessage: parsed.thankYouMessage ?? null,
        score: parsed.score,
        maxScore: parsed.maxScore,
        assessmentLabel: parsed.assessmentLabel ?? matchedBand?.label ?? null,
        assessmentDescription: parsed.assessmentDescription ?? matchedBand?.description ?? null,
        assessmentColor: parsed.assessmentColor ?? matchedBand?.color ?? null,
        canRetake: parsed.canRetake,
        responseId: responseIdFromQuery,
        scoreThresholdPercent: parsed.scoreThresholdPercent ?? null,
        highScoreMessage: parsed.highScoreMessage ?? null,
        lowScoreMessage: parsed.lowScoreMessage ?? null,
      });
    } catch (error) {
      console.error("Unable to hydrate thank-you view", error);
    }
  }, [responseIdFromQuery, state]);

  const viewState = state ?? cachedState;
  const thresholdSource = viewState?.scoreThresholdPercent;

  const percentage = useMemo(() => {
    if (!viewState || typeof viewState.score !== "number" || typeof viewState.maxScore !== "number" || viewState.maxScore === 0) {
      return null;
    }
    return Math.round((viewState.score / viewState.maxScore) * 100);
  }, [viewState]);

  const title = viewState?.formTitle ?? "Thank you";
  const message = viewState?.thankYouMessage?.trim() || "We appreciate your time. We will be in touch if any follow-up is needed.";
  const isQuiz = viewState?.formType === "quiz";
  const assessmentLabel = viewState?.assessmentLabel?.trim();
  const assessmentDescription = viewState?.assessmentDescription?.trim();
  const assessmentColor = viewState?.assessmentColor?.trim();
  const canRetake = viewState?.canRetake ?? true;
  const responseId = viewState?.responseId ?? responseIdFromQuery;
  const resolvedThreshold = useMemo(() => {
    const fallback = Number.isFinite(SCORE_THRESHOLD_PERCENT) ? SCORE_THRESHOLD_PERCENT : 70;
    const source = typeof thresholdSource === "number" ? thresholdSource : fallback;
    return Math.min(Math.max(source, 0), 100);
  }, [thresholdSource]);

  const resolvedHighScoreMessage = viewState?.highScoreMessage?.trim() || HIGH_SCORE_MESSAGE;
  const resolvedLowScoreMessage = viewState?.lowScoreMessage?.trim() || LOW_SCORE_MESSAGE;

  const scoreMessage = useMemo(() => {
    if (!isQuiz || percentage === null) return null;
    const passed = percentage >= resolvedThreshold;
    return {
      passed,
      message: passed ? resolvedHighScoreMessage : resolvedLowScoreMessage,
    };
  }, [isQuiz, percentage, resolvedThreshold, resolvedHighScoreMessage, resolvedLowScoreMessage]);

  const handleRetake = () => {
    if (slug) {
      navigate(`/forms/${slug}`);
    } else {
      navigate("/");
    }
  };

  const handleViewAnswers = () => {
    if (!slug || !responseId) return;
    navigate(`/forms/${slug}/responses/${responseId}`);
  };

  const handleBackHome = () => navigate("/");

  return (
    <Layout>
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-2xl mx-auto space-y-6 text-center">
          <div className="space-y-2">
            <h1 className="text-4xl font-bold">{title}</h1>
            <p className="text-muted-foreground">{message}</p>
          </div>

          {viewState ? (
            <Card className="border-2">
              <CardHeader>
                <CardTitle className="flex items-center justify-center gap-2">
                  <Trophy className="h-5 w-5 text-primary" />
                  Submission Summary
                </CardTitle>
                <CardDescription>Share this page with participants if you want them to record their score.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-6 md:grid-cols-3 text-center">
                  <div>
                    <p className="text-sm text-muted-foreground">Score</p>
                    <p className="text-3xl font-bold">{viewState.score ?? "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Total</p>
                    <p className="text-3xl font-bold">{viewState.maxScore ?? "-"}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Percentage</p>
                    <p className="text-3xl font-bold">{percentage !== null ? `${percentage}%` : "-"}</p>
                  </div>
                </div>
                {assessmentLabel ? (
                  <div className="mt-6 space-y-2">
                    <div
                      className="rounded-lg border px-4 py-3"
                      style={assessmentColor ? { borderColor: assessmentColor, backgroundColor: `${assessmentColor}22` } : undefined}
                    >
                      <p className="text-sm font-semibold" style={assessmentColor ? { color: assessmentColor } : undefined}>
                        {assessmentLabel}
                      </p>
                      {assessmentDescription ? <p className="text-sm text-muted-foreground">{assessmentDescription}</p> : null}
                    </div>
                  </div>
                ) : isQuiz ? (
                  <p className="mt-6 text-sm text-muted-foreground">Great job! Keep practicing to improve your score.</p>
                ) : (
                  <p className="mt-6 text-sm text-muted-foreground">Your response has been recorded.</p>
                )}
                {scoreMessage ? (
                  <p
                    className={`mt-4 text-sm font-medium ${scoreMessage.passed ? "text-emerald-600" : "text-destructive"}`}
                  >
                    {scoreMessage.message}
                  </p>
                ) : null}
                <Separator className="my-6" />
                <div className="flex flex-col items-center gap-4">
                  {canRetake ? (
                    <Button onClick={handleRetake} variant="secondary">
                      Retake
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">You have completed this form and no further action is required.</p>
                  )}
                  {responseId ? (
                    <Button onClick={handleViewAnswers} className="gap-2">
                      <FileText className="h-4 w-4" />
                      View Answers
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border">
              <CardContent className="py-10">
                <p className="text-muted-foreground">We could not find your latest submission details. Please start again.</p>
                <div className="mt-6 flex justify-center">
                  <Button onClick={handleBackHome}>
                    Return Home
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default ThankYou;
