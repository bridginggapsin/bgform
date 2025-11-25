import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { AttemptIdentifier, FormRecord } from "@/types/forms";
import type { PostgrestError, User } from "@supabase/supabase-js";
import { format } from "date-fns";
import { Loader2, ArrowLeft, Award } from "lucide-react";
import { formatAnswerValue } from "@/lib/utils";

interface AnswerRecord {
  id: string;
  question_id: string;
  answer_value: unknown;
  is_correct: boolean | null;
  form_questions?: {
    question_text: string;
    question_type: string;
  } | null;
}

interface ResponseDetail {
  id: string;
  respondent_name: string;
  respondent_email: string | null;
  respondent_phone: string | null;
  score: number | null;
  max_score: number | null;
  submitted_at: string;
  assessment_label: string | null;
  assessment_description: string | null;
  assessment_color: string | null;
  attempt_identifier_value?: string | null;
  attempt_source?: AttemptIdentifier | null;
  device_info?: Record<string, unknown> | null;
  form_answers?: AnswerRecord[];
}

interface DeviceInfoPayload {
  userAgent?: string;
  language?: string;
  platform?: string;
  timezone?: string;
  screen?: {
    width?: number;
    height?: number;
    pixelRatio?: number;
  };
}

const attemptSourceLabels: Record<AttemptIdentifier, string> = {
  email: "Email address",
  phone: "Phone number",
  either: "Email or phone",
};

const formatScreenDetails = (screen?: DeviceInfoPayload["screen"]) => {
  if (!screen) return null;
  const { width, height, pixelRatio } = screen;
  if (!width || !height) return null;
  return `${width} × ${height}${pixelRatio ? ` (${pixelRatio}x)` : ""}`;
};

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

const baseResponseSelect =
  "id, respondent_name, respondent_email, respondent_phone, score, max_score, submitted_at, assessment_label, assessment_description, assessment_color";

const metadataResponseSelect =
  `${baseResponseSelect}, attempt_identifier_value, attempt_source, device_info`;

const metadataColumnKeywords = ["attempt_identifier_value", "attempt_source", "device_info"] as const;

const isMetadataColumnError = (error?: PostgrestError | null) => {
  if (!error) return false;
  if ((error as PostgrestError).code === "42703") return true;
  const haystack = `${error.message ?? ""} ${error.details ?? ""} ${(error as PostgrestError).hint ?? ""}`.toLowerCase();
  if (!haystack.trim()) return false;
  return metadataColumnKeywords.some((keyword) => haystack.includes(keyword));
};

let formResponsesMetadataFetchSupported: boolean | null = readStoredMetadataSupport();
let metadataFetchProbeAttempted = false;

const AdminResponseDetail = () => {
  const { formId, responseId } = useParams<{ formId: string; responseId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [form, setForm] = useState<FormRecord | null>(null);
  const [response, setResponse] = useState<ResponseDetail | null>(null);
  const [loadingForm, setLoadingForm] = useState(true);
  const [loadingResponse, setLoadingResponse] = useState(true);
  const [metadataSupported, setMetadataSupported] = useState(formResponsesMetadataFetchSupported !== false);
  const metadataSupportedRef = useRef(formResponsesMetadataFetchSupported !== false);
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.toLowerCase();

  useEffect(() => {
    const loadSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      setUser(session?.user ?? null);
      setCheckingSession(false);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    loadSession();

    return () => subscription.unsubscribe();
  }, []);

  const isAdmin = useMemo(() => {
    if (!user) return false;
    if (!adminEmail) return true;
    return user.email?.toLowerCase() === adminEmail;
  }, [user, adminEmail]);

  const fetchForm = useCallback(async () => {
    if (!formId || !user || !isAdmin) return;
    setLoadingForm(true);
    const { data, error } = await supabase
      .from("forms")
      .select("*")
      .eq("id", formId)
      .single();

    if (error || !data) {
      toast({ title: "Form unavailable", description: error?.message ?? "Try again later", variant: "destructive" });
      setForm(null);
    } else if ((data as FormRecord).created_by !== user.id) {
      toast({ title: "Not authorized", description: "You do not own this form.", variant: "destructive" });
      setForm(null);
    } else {
      setForm(data as FormRecord);
    }
    setLoadingForm(false);
  }, [formId, user, isAdmin, toast]);

  const fetchResponse = useCallback(async () => {
    if (!formId || !responseId || !user || !isAdmin) return;
    setLoadingResponse(true);

    const responseQuery = (selectClause: string) =>
      supabase
        .from("form_responses")
        .select(selectClause)
        .eq("id", responseId)
        .eq("form_id", formId)
        .single();

    let includeMetadata = metadataSupportedRef.current;
    const shouldProbeMetadata = metadataSupportedRef.current === false && !metadataFetchProbeAttempted;
    if (shouldProbeMetadata) {
      includeMetadata = true;
      metadataFetchProbeAttempted = true;
    }
    let { data, error } = await responseQuery(includeMetadata ? metadataResponseSelect : baseResponseSelect);

    if (error && includeMetadata && isMetadataColumnError(error)) {
      metadataSupportedRef.current = false;
      formResponsesMetadataFetchSupported = false;
      writeStoredMetadataSupport(false);
      setMetadataSupported(false);
      includeMetadata = false;
      ({ data, error } = await responseQuery(baseResponseSelect));
    } else if (!error && includeMetadata && !metadataSupportedRef.current) {
      metadataSupportedRef.current = true;
      formResponsesMetadataFetchSupported = true;
      metadataFetchProbeAttempted = false;
      writeStoredMetadataSupport(true);
      setMetadataSupported(true);
    }

    if (error || !data) {
      toast({ title: "Response unavailable", description: error?.message ?? "Try again", variant: "destructive" });
      setResponse(null);
      setLoadingResponse(false);
      return;
    }

    const { data: answersData, error: answersError } = await supabase
      .from("form_answers")
      .select("id, question_id, answer_value, is_correct, form_questions(question_text, question_type)")
      .eq("response_id", responseId)
      .order("created_at", { ascending: true });

    if (answersError) {
      console.error("Failed to load answers", answersError);
    }

    const detail = data as ResponseDetail;
    detail.form_answers = (answersData as AnswerRecord[]) ?? [];
    setResponse(detail);
    setLoadingResponse(false);
  }, [formId, responseId, user, isAdmin, toast]);

  useEffect(() => {
    if (isAdmin) {
      fetchForm();
      fetchResponse();
    }
  }, [isAdmin, fetchForm, fetchResponse]);

  const percent = useMemo(() => {
    if (typeof response?.score !== "number" || typeof response.max_score !== "number" || response.max_score === 0) {
      return null;
    }
    return Math.round((response.score / response.max_score) * 100);
  }, [response]);

  const deviceDetails = useMemo(() => {
    if (!response?.device_info || typeof response.device_info !== "object" || Array.isArray(response.device_info)) {
      return null;
    }

    const raw = response.device_info as DeviceInfoPayload;
    const sanitized: DeviceInfoPayload = {};

    if (raw.userAgent && typeof raw.userAgent === "string") {
      sanitized.userAgent = raw.userAgent;
    }
    if (raw.language && typeof raw.language === "string") {
      sanitized.language = raw.language;
    }
    if (raw.platform && typeof raw.platform === "string") {
      sanitized.platform = raw.platform;
    }
    if (raw.timezone && typeof raw.timezone === "string") {
      sanitized.timezone = raw.timezone;
    }
    if (raw.screen && typeof raw.screen === "object") {
      const screenInfo = {
        width: typeof raw.screen.width === "number" ? raw.screen.width : undefined,
        height: typeof raw.screen.height === "number" ? raw.screen.height : undefined,
        pixelRatio: typeof raw.screen.pixelRatio === "number" ? raw.screen.pixelRatio : undefined,
      };
      if (screenInfo.width || screenInfo.height || screenInfo.pixelRatio) {
        sanitized.screen = screenInfo;
      }
    }

    return Object.keys(sanitized).length > 0 ? sanitized : null;
  }, [response]);

  const identifierTypeLabel = !metadataSupported
    ? "Unavailable"
    : response?.attempt_source
      ? attemptSourceLabels[response.attempt_source]
      : "Not provided";
  const identifierValue = metadataSupported ? response?.attempt_identifier_value ?? "Not captured" : "Unavailable";
  const screenSummary = metadataSupported && deviceDetails?.screen ? formatScreenDetails(deviceDetails.screen) : null;

  if (checkingSession) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  if (!user) {
    return (
      <Layout>
        <div className="container mx-auto px-4 py-16 text-center space-y-4">
          <p className="text-xl font-semibold">Admin access required</p>
          <Button onClick={() => navigate("/auth")}>Go to Login</Button>
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return (
      <Layout user={user}>
        <div className="container mx-auto px-4 py-16 text-center space-y-4">
          <p className="text-xl font-semibold">Not authorized</p>
          <Button onClick={() => navigate("/")}>Back home</Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout user={user}>
      <div className="container mx-auto px-4 py-10 space-y-6">
        <Button variant="ghost" className="w-fit gap-2 px-0" onClick={() => navigate(`/admin/forms/${formId}/responses`)}>
          <ArrowLeft className="h-4 w-4" /> Back to responses
        </Button>

        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold">{form?.title ?? "Form"}</h1>
          <p className="text-muted-foreground">Participant response detail</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Participant</CardTitle>
              <CardDescription>Contact details captured during submission.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingResponse ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading response...
                </div>
              ) : !response ? (
                <p className="text-muted-foreground">Response not found.</p>
              ) : (
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-muted-foreground">Name</p>
                    <p className="font-medium">{response.respondent_name || "Anonymous"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Email</p>
                    <p className="font-medium">{response.respondent_email || "—"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Phone</p>
                    <p className="font-medium">{response.respondent_phone || "—"}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Submitted</p>
                    <p className="font-medium">{response.submitted_at ? format(new Date(response.submitted_at), "PPpp") : "—"}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Score & Assessment</CardTitle>
              <CardDescription>Only populated for quiz forms.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingResponse ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading score...
                </div>
              ) : !response ? (
                <p className="text-muted-foreground">No response.</p>
              ) : form?.form_type !== "quiz" ? (
                <p className="text-muted-foreground">This form does not calculate scores.</p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Total score</p>
                    <p className="text-2xl font-bold">
                      {typeof response.score === "number" ? response.score : "—"} / {typeof response.max_score === "number" ? response.max_score : "—"}
                    </p>
                    {percent !== null && <p className="text-sm text-muted-foreground">{percent}%</p>}
                  </div>
                  {response.assessment_label ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-primary" />
                        <p className="font-semibold">{response.assessment_label}</p>
                      </div>
                      {response.assessment_description && <p className="text-sm text-muted-foreground">{response.assessment_description}</p>}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No assessment matched this score.</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Submission Metadata</CardTitle>
            <CardDescription>Attempt context and captured device signals.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {loadingResponse ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading metadata...
              </div>
            ) : !response ? (
              <p className="text-muted-foreground">Metadata unavailable.</p>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="text-muted-foreground">Attempt ID</p>
                  <p className="font-mono text-xs break-all">{response.id}</p>
                </div>
                {metadataSupported ? (
                  <>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <p className="text-muted-foreground">Identifier type</p>
                        <p className="font-medium">{identifierTypeLabel}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Identifier value</p>
                        <p className="font-medium">{identifierValue}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Device info</p>
                      {deviceDetails ? (
                        <div className="mt-1 space-y-1">
                          {deviceDetails.userAgent && (
                            <p>
                              <span className="text-muted-foreground">User agent:</span> {deviceDetails.userAgent}
                            </p>
                          )}
                          {deviceDetails.platform && (
                            <p>
                              <span className="text-muted-foreground">Platform:</span> {deviceDetails.platform}
                            </p>
                          )}
                          {deviceDetails.language && (
                            <p>
                              <span className="text-muted-foreground">Language:</span> {deviceDetails.language}
                            </p>
                          )}
                          {deviceDetails.timezone && (
                            <p>
                              <span className="text-muted-foreground">Timezone:</span> {deviceDetails.timezone}
                            </p>
                          )}
                          {screenSummary && (
                            <p>
                              <span className="text-muted-foreground">Screen:</span> {screenSummary}
                            </p>
                          )}
                          {!deviceDetails.userAgent &&
                            !deviceDetails.platform &&
                            !deviceDetails.language &&
                            !deviceDetails.timezone &&
                            !screenSummary && <p className="font-medium">Not captured</p>}
                        </div>
                      ) : (
                        <p className="font-medium">Not captured</p>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    Attempt metadata is not available on this environment. Run migration 20251125090000 to enable these analytics.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Answers</CardTitle>
            <CardDescription>Each response compared with the configured answer key.</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingResponse ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading answers...
              </div>
            ) : !response ? (
              <p className="text-muted-foreground">Unable to load answers.</p>
            ) : response.form_answers?.length === 0 ? (
              <p className="text-muted-foreground">No answers were recorded for this submission.</p>
            ) : (
              <div className="space-y-4">
                {response.form_answers.map((answer, index) => {
                  const questionText = answer.form_questions?.question_text ?? `Question ${index + 1}`;
                  const isCorrect = form?.form_type === "quiz" ? answer.is_correct : null;
                  return (
                    <div key={answer.id} className="rounded-lg border p-4 space-y-2">
                      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                        <p className="font-semibold">
                          {index + 1}. {questionText}
                        </p>
                        {isCorrect !== null && (
                          <Badge variant={isCorrect ? "secondary" : "destructive"}>{isCorrect ? "Correct" : "Incorrect"}</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">Answer</p>
                      <p className="text-base">{formatAnswerValue(answer.answer_value)}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
};

export default AdminResponseDetail;
