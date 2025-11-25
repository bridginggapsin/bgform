import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@supabase/supabase-js";
import type {
  AssessmentDraft,
  AttemptIdentifier,
  FormRecord,
  FormType,
  FormWithQuestions,
  OptionDraft,
  QuestionDraft,
  QuestionType,
} from "@/types/forms";
import { slugify, formatAnswerValue, cn } from "@/lib/utils";
import { format } from "date-fns";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Link as LinkIcon,
  Loader2,
  Plus,
  Share2,
  Trash,
  Users,
} from "lucide-react";

interface FormListItem extends FormRecord {
  form_questions: { count: number | null }[];
  form_responses: { count: number | null }[];
}

interface ResponseWithAnswers {
  id: string;
  respondent_name: string;
  respondent_email: string | null;
  respondent_phone: string | null;
  score: number;
  max_score: number;
  submitted_at: string;
  form_answers: Array<{
    id: string;
    question_id: string;
    answer_value: unknown;
    is_correct: boolean;
    form_questions?: { question_text: string } | null;
  }>;
}

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const AdminDashboard = () => {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [forms, setForms] = useState<FormListItem[]>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [builderInitialData, setBuilderInitialData] = useState<FormWithQuestions | null>(null);
  const [builderMode, setBuilderMode] = useState<"create" | "edit">("create");
  const [loadingFormDetailId, setLoadingFormDetailId] = useState<string | null>(null);
  const [formToDelete, setFormToDelete] = useState<FormRecord | null>(null);
  const [deletingForm, setDeletingForm] = useState(false);
  const navigate = useNavigate();
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.toLowerCase();
  const { toast } = useToast();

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
    if (!adminEmail) return true; // fallback when env not provided
    return user.email?.toLowerCase() === adminEmail;
  }, [user, adminEmail]);

  const fetchForms = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoadingForms(true);
    const { data, error } = await supabase
      .from("forms")
      .select("*, form_questions(count), form_responses(count)")
      .eq("created_by", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      setForms((data as FormListItem[]) ?? []);
    }
    setLoadingForms(false);
  }, [user, isAdmin, toast]);

  useEffect(() => {
    if (isAdmin) {
      fetchForms();
    }
  }, [isAdmin, fetchForms]);

  const handleCopyLink = async (slug: string) => {
    const link = `${window.location.origin}/forms/${slug}`;
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: "Link copied", description: "Share this URL with respondents" });
    } catch (error) {
      console.error(error);
      toast({ title: "Unable to copy", description: link, variant: "destructive" });
    }
  };

  const handleToggleActive = async (formId: string, nextState: boolean) => {
    const { error } = await supabase.from("forms").update({ is_active: nextState }).eq("id", formId);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      fetchForms();
    }
  };

  const handleDownloadResponses = async (form: FormRecord) => {
    setDownloadingId(form.id);
    const { data, error } = await supabase
      .from("form_responses")
      .select(
        "id, respondent_name, respondent_email, respondent_phone, score, max_score, submitted_at, form_answers(id, question_id, answer_value, is_correct, form_questions(question_text))",
      )
      .eq("form_id", form.id)
      .order("submitted_at", { ascending: false });

    setDownloadingId(null);

    if (error) {
      toast({ title: "Download failed", description: error.message, variant: "destructive" });
      return;
    }

    const responses = (data as ResponseWithAnswers[]) ?? [];
    if (responses.length === 0) {
      toast({ title: "No responses yet", description: "Share the form link to collect data" });
      return;
    }

    const header = [
      "form_title",
      "response_id",
      "submitted_at",
      "respondent_name",
      "respondent_email",
      "respondent_phone",
      "question",
      "answer",
      "is_correct",
      "score",
      "max_score",
    ];

    const rows = responses.flatMap((response) => {
      if (!response.form_answers?.length) {
        return [
          [
            form.title,
            response.id,
            response.submitted_at,
            response.respondent_name,
            response.respondent_email ?? "",
            response.respondent_phone ?? "",
            "",
            "",
            "",
            response.score,
            response.max_score,
          ],
        ];
      }

      return response.form_answers.map((answer) => [
        form.title,
        response.id,
        response.submitted_at,
        response.respondent_name,
        response.respondent_email ?? "",
        response.respondent_phone ?? "",
        answer.form_questions?.question_text ?? answer.question_id,
        formatAnswerValue(answer.answer_value),
        answer.is_correct ? "true" : "false",
        response.score,
        response.max_score,
      ]);
    });

    const csv = [header, ...rows]
      .map((line) =>
        line
          .map((value) => {
            const safeValue = `${value ?? ""}`.replace(/"/g, '""');
            return `"${safeValue}"`;
          })
          .join(","),
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugify(form.title)}-responses.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: "Download ready", description: "CSV file generated" });
  };

  const handleViewResponses = (form: FormRecord) => {
    navigate(`/admin/forms/${form.id}/responses`);
  };

  const handleEditForm = async (form: FormRecord) => {
    setLoadingFormDetailId(form.id);
    const { data, error } = await supabase
      .from("forms")
      .select(
        "id, title, description, form_type, slug, is_active, max_score, thank_you_message, created_by, attempt_limit, attempt_identifier, score_threshold_percent, high_score_message, low_score_message, form_questions(id, question_text, question_type, is_required, score, order_index, help_text, question_options(id, option_label, option_value, is_correct, option_score, order_index)), form_assessments(id, label, description, min_score, max_score, color, order_index))",
      )
      .eq("id", form.id)
      .single();

    setLoadingFormDetailId(null);

    if (error || !data) {
      toast({ title: "Unable to load form", description: error?.message ?? "Try again", variant: "destructive" });
      return;
    }

    setBuilderMode("edit");
    setBuilderInitialData(data as FormWithQuestions);
    setShowBuilder(true);
  };

  const handleDeleteForm = async () => {
    if (!formToDelete) return;
    setDeletingForm(true);
    const { error } = await supabase.from("forms").delete().eq("id", formToDelete.id);
    setDeletingForm(false);

    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Form removed", description: "This form and its responses were deleted" });
    setFormToDelete(null);
    fetchForms();
  };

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
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-2xl font-semibold">Admin access required</h2>
          <p className="text-muted-foreground">Please log in with the configured admin credentials.</p>
          <Button onClick={() => (window.location.href = "/auth")}>Go to Login</Button>
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return (
      <Layout user={user}>
        <div className="container mx-auto px-4 py-16 text-center space-y-4">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-2xl font-semibold">Not authorized</h2>
          <p className="text-muted-foreground">You are logged in, but this account is not the designated admin.</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout user={user}>
      <div className="container mx-auto px-4 py-10 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight">Admin Dashboard</h1>
            <p className="text-muted-foreground">Create forms, build quizzes, and export participant data.</p>
          </div>
          <Button
            onClick={() => {
              setBuilderMode("create");
              setBuilderInitialData(null);
              setShowBuilder(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            New Form
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Live Forms</CardTitle>
            <CardDescription>Copy a unique link or download the latest responses.</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingForms ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading...
              </div>
            ) : forms.length === 0 ? (
              <p className="text-muted-foreground">No forms yet. Create your first quiz above.</p>
            ) : (
              <div className="space-y-4">
                {forms.map((form) => {
                  const responses = form.form_responses?.[0]?.count ?? 0;
                  const questionCount = form.form_questions?.[0]?.count ?? 0;
                  return (
                    <div key={form.id} className="border rounded-lg p-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="text-xl font-semibold">{form.title}</h3>
                          <Badge variant="secondary" className="capitalize">
                            {form.form_type}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">{form.description}</p>
                        <p className="text-xs text-muted-foreground mt-2">
                          {questionCount} questions · {responses} responses · Updated {format(new Date(form.updated_at), "PPP")}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <div className="flex items-center gap-2 text-sm">
                          <Switch checked={form.is_active} onCheckedChange={(checked) => handleToggleActive(form.id, checked)} id={`toggle-${form.id}`} />
                          <Label htmlFor={`toggle-${form.id}`}>{form.is_active ? "Active" : "Paused"}</Label>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => handleCopyLink(form.slug)}
                          disabled={!form.is_active}
                          title={form.is_active ? undefined : "Activate the form before sharing"}
                        >
                          <Share2 className="h-4 w-4" /> Copy Link
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2"
                          onClick={() => window.open(`/forms/${form.slug}`, "_blank") ?? undefined}
                          disabled={!form.is_active}
                          title={form.is_active ? undefined : "Enable the form to preview the participant link"}
                        >
                          <LinkIcon className="h-4 w-4" /> Open
                        </Button>
                        <Button variant="outline" size="sm" className="gap-2" onClick={() => handleViewResponses(form)}>
                          <Users className="h-4 w-4" /> Responses
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="gap-2"
                          onClick={() => handleDownloadResponses(form)}
                          disabled={downloadingId === form.id}
                        >
                          {downloadingId === form.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Export
                        </Button>
                        <Button variant="outline" size="sm" className="gap-2" onClick={() => handleEditForm(form)} disabled={loadingFormDetailId === form.id}>
                          {loadingFormDetailId === form.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Edit3 className="h-4 w-4" />} Edit
                        </Button>
                        <Button variant="destructive" size="sm" className="gap-2" onClick={() => setFormToDelete(form)}>
                          <Trash className="h-4 w-4" /> Delete
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <FormBuilderDialog
          open={showBuilder}
          onOpenChange={(value) => {
            setShowBuilder(value);
            if (!value) {
              setBuilderInitialData(null);
              setBuilderMode("create");
            }
          }}
          userId={user.id}
          mode={builderMode}
          initialData={builderInitialData}
          onSaved={() => {
            fetchForms();
            setShowBuilder(false);
            setBuilderInitialData(null);
            setBuilderMode("create");
          }}
        />

        <AlertDialog open={!!formToDelete} onOpenChange={(open) => (!open ? setFormToDelete(null) : undefined)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this form?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove "{formToDelete?.title}" and all related questions and responses.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deletingForm}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteForm} disabled={deletingForm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                {deletingForm ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Layout>
  );
};

interface BuilderProps {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  userId: string;
  onSaved: () => void;
  mode: "create" | "edit";
  initialData: FormWithQuestions | null;
}

type BuilderStep = 1 | 2;

const steps: Array<{ id: BuilderStep; title: string; description: string }> = [
  { id: 1, title: "Form details", description: "Basics that respondents will see" },
  { id: 2, title: "Question builder", description: "Add questions and scoring" },
];

const DEFAULT_SCORE_THRESHOLD = Number(import.meta.env.VITE_SCORE_THRESHOLD_PERCENT ?? 70);
const FALLBACK_SCORE_THRESHOLD = Number.isFinite(DEFAULT_SCORE_THRESHOLD) ? DEFAULT_SCORE_THRESHOLD : 70;
const DEFAULT_HIGH_SCORE_MESSAGE =
  import.meta.env.VITE_HIGH_SCORE_MESSAGE?.trim() || "Fantastic work! You’re on the right track—keep it up.";
const DEFAULT_LOW_SCORE_MESSAGE =
  import.meta.env.VITE_LOW_SCORE_MESSAGE?.trim() ||
  "We’d love to help you improve. Contact our coaching desk at +1 (800) 555-0199 for personalized support.";

const FormBuilderDialog = ({ open, onOpenChange, userId, onSaved, mode, initialData }: BuilderProps) => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [thankYouMessage, setThankYouMessage] = useState("");
  const [scoreThreshold, setScoreThreshold] = useState<number>(FALLBACK_SCORE_THRESHOLD);
  const [highScoreMessage, setHighScoreMessage] = useState<string>(DEFAULT_HIGH_SCORE_MESSAGE);
  const [lowScoreMessage, setLowScoreMessage] = useState<string>(DEFAULT_LOW_SCORE_MESSAGE);
  const [formType, setFormType] = useState<FormType>("quiz");
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [limitMode, setLimitMode] = useState<"unlimited" | "limited">("unlimited");
  const [attemptLimit, setAttemptLimit] = useState(1);
  const [attemptIdentifier, setAttemptIdentifier] = useState<AttemptIdentifier>("either");
  const [assessments, setAssessments] = useState<AssessmentDraft[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<QuestionDraft>(() => createEmptyQuestion(0));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [builderStep, setBuilderStep] = useState<BuilderStep>(1);
  const [existingQuestionIds, setExistingQuestionIds] = useState<string[]>([]);
  const [existingOptionIds, setExistingOptionIds] = useState<string[]>([]);
  const [existingAssessmentIds, setExistingAssessmentIds] = useState<string[]>([]);
  const [activeFormId, setActiveFormId] = useState<string | null>(null);
  const { toast } = useToast();
  const isEditing = mode === "edit" && !!activeFormId;

  const resetDialog = () => {
    setTitle("");
    setDescription("");
    setThankYouMessage("");
    setScoreThreshold(FALLBACK_SCORE_THRESHOLD);
    setHighScoreMessage(DEFAULT_HIGH_SCORE_MESSAGE);
    setLowScoreMessage(DEFAULT_LOW_SCORE_MESSAGE);
    setFormType("quiz");
    setLimitMode("unlimited");
    setAttemptLimit(1);
    setAttemptIdentifier("either");
    setAssessments([]);
    setQuestions([]);
    setCurrentQuestion(createEmptyQuestion(0));
    setEditingId(null);
    setBuilderStep(1);
    setExistingQuestionIds([]);
    setExistingOptionIds([]);
    setExistingAssessmentIds([]);
    setActiveFormId(null);
  };

  useEffect(() => {
    if (!open) {
      resetDialog();
      return;
    }

    if (mode === "edit" && initialData) {
      setActiveFormId(initialData.id);
      setTitle(initialData.title);
      setDescription(initialData.description ?? "");
      setThankYouMessage(initialData.thank_you_message ?? "");
      setScoreThreshold(
        typeof initialData.score_threshold_percent === "number"
          ? Math.min(Math.max(initialData.score_threshold_percent, 0), 100)
          : FALLBACK_SCORE_THRESHOLD,
      );
      setHighScoreMessage(initialData.high_score_message ?? DEFAULT_HIGH_SCORE_MESSAGE);
      setLowScoreMessage(initialData.low_score_message ?? DEFAULT_LOW_SCORE_MESSAGE);
      setFormType(initialData.form_type);
      setLimitMode(initialData.attempt_limit ? "limited" : "unlimited");
      setAttemptLimit(initialData.attempt_limit ?? 1);
      setAttemptIdentifier(initialData.attempt_identifier ?? "either");

      const sortedQuestions = [...(initialData.form_questions || [])]
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
        .map((question, index) => ({
          id: question.id,
          question_text: question.question_text,
          question_type: question.question_type,
          is_required: question.is_required,
          score: question.score,
          help_text: question.help_text ?? "",
          order_index: index,
          options:
            question.question_type === "single_choice" || question.question_type === "multi_choice"
              ? (question.question_options || [])
                  .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
                  .map((option, optionIndex) => ({
                    id: option.id,
                    option_label: option.option_label,
                    option_value: option.option_value,
                    is_correct: option.is_correct,
                    order_index: optionIndex,
                    score: option.option_score ?? 0,
                  }))
              : [],
        }));

      setQuestions(sortedQuestions);
      setExistingQuestionIds(sortedQuestions.map((question) => question.id));
      setExistingOptionIds(
        sortedQuestions.flatMap((question) => question.options.map((option) => option.id)),
      );
      const sortedAssessments = [...(initialData.form_assessments || [])]
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
        .map((band, index) => ({
          id: band.id,
          label: band.label,
          description: band.description ?? "",
          min_score: band.min_score,
          max_score: band.max_score,
          color: band.color ?? "",
          order_index: index,
        }));
      setAssessments(sortedAssessments);
      setExistingAssessmentIds(sortedAssessments.map((band) => band.id));
      setCurrentQuestion(createEmptyQuestion(sortedQuestions.length));
      setBuilderStep(1);
    } else if (mode === "create") {
      resetDialog();
    }
  }, [open, initialData, mode]);

  useEffect(() => {
    if (formType !== "quiz" && assessments.length > 0) {
      setAssessments([]);
    }
  }, [formType, assessments.length]);

  const handleOptionChange = (optionId: string, field: keyof OptionDraft, rawValue: string | boolean | number) => {
    setCurrentQuestion((prev) => {
      const normalizedValue = field === "score" ? Number(rawValue) || 0 : rawValue;
      let nextOptions = prev.options.map((option) => {
        if (option.id !== optionId) return option;
        if (field === "score" && typeof normalizedValue === "number") {
          return { ...option, score: normalizedValue };
        }
        if (field === "is_correct" && typeof normalizedValue === "boolean") {
          return { ...option, is_correct: normalizedValue };
        }
        return { ...option, [field]: normalizedValue } as OptionDraft;
      });

      if (field === "is_correct" && prev.question_type === "single_choice" && Boolean(normalizedValue)) {
        nextOptions = nextOptions.map((option) => ({
          ...option,
          is_correct: option.id === optionId,
        }));
      }

      return { ...prev, options: nextOptions };
    });
  };

  const handleQuestionTypeChange = (type: QuestionType) => {
    setCurrentQuestion((prev) => ({
      ...prev,
      question_type: type,
      options:
        type === "single_choice" || type === "multi_choice"
          ? prev.options.length > 0
            ? prev.options
            : [createEmptyOption(0), createEmptyOption(1)]
          : [],
    }));
  };

  const appendOption = () => {
    setCurrentQuestion((prev) => ({
      ...prev,
      options: [...prev.options, createEmptyOption(prev.options.length)],
    }));
  };

  const removeOption = (optionId: string) => {
    setCurrentQuestion((prev) => ({
      ...prev,
      options: prev.options.filter((option) => option.id !== optionId),
    }));
  };

  const addAssessmentBand = () => {
    setAssessments((prev) => [...prev, createEmptyAssessment(prev.length)]);
  };

  const handleAssessmentChange = (bandId: string, field: keyof AssessmentDraft, rawValue: string | number) => {
    setAssessments((prev) =>
      prev.map((band) => {
        if (band.id !== bandId) return band;
        if (field === "min_score" || field === "max_score" || field === "order_index") {
          const numeric = typeof rawValue === "number" ? rawValue : Number(rawValue);
          return { ...band, [field]: Number.isFinite(numeric) ? numeric : 0 } as AssessmentDraft;
        }
        return { ...band, [field]: String(rawValue) } as AssessmentDraft;
      }),
    );
  };

  const removeAssessmentBand = (bandId: string) => {
    setAssessments((prev) => prev.filter((band) => band.id !== bandId).map((band, index) => ({ ...band, order_index: index })));
  };

  const validateQuestion = () => {
    if (!currentQuestion.question_text.trim()) {
      toast({ title: "Question text required", variant: "destructive" });
      return false;
    }

    if ((currentQuestion.question_type === "single_choice" || currentQuestion.question_type === "multi_choice") && currentQuestion.options.length < 2) {
      toast({ title: "Add at least two options", variant: "destructive" });
      return false;
    }

    if (formType === "quiz" && (currentQuestion.question_type === "single_choice" || currentQuestion.question_type === "multi_choice")) {
      const hasCorrect = currentQuestion.options.some((option) => option.is_correct);
      if (!hasCorrect) {
        toast({ title: "Mark a correct option", description: "Quiz questions need at least one correct answer", variant: "destructive" });
        return false;
      }
    }

    return true;
  };

  const handleAddQuestion = () => {
    if (!validateQuestion()) return;

    if (editingId) {
      setQuestions((prev) => prev.map((question) => (question.id === editingId ? { ...currentQuestion, order_index: question.order_index } : question)));
      setEditingId(null);
    } else {
      setQuestions((prev) => [...prev, { ...currentQuestion, order_index: prev.length }]);
    }

    setCurrentQuestion(createEmptyQuestion(questions.length + 1));
  };

  const handleEditQuestion = (question: QuestionDraft) => {
    setEditingId(question.id);
    setCurrentQuestion({ ...question });
  };

  const handleDeleteQuestion = (questionId: string) => {
    setQuestions((prev) => prev.filter((question) => question.id !== questionId));
  };

  const calculateQuestionMaxScore = useCallback((question: QuestionDraft) => {
    if (question.question_type === "single_choice") {
      const correctOptions = question.options.filter((option) => option.is_correct);
      if (correctOptions.length === 0) {
        return question.score ?? 0;
      }
      return Math.max(...correctOptions.map((option) => option.score ?? 0));
    }
    if (question.question_type === "multi_choice") {
      const correctOptions = question.options.filter((option) => option.is_correct);
      if (correctOptions.length === 0) {
        return question.score ?? 0;
      }
      return correctOptions.reduce((sum, option) => sum + (option.score ?? 0), 0);
    }
    return question.score ?? 0;
  }, []);

  const maxScore = useMemo(() => {
    if (formType !== "quiz") return 0;
    return questions.reduce((total, question) => total + calculateQuestionMaxScore(question), 0);
  }, [questions, formType, calculateQuestionMaxScore]);

  const handleSaveForm = async () => {
    if (!title.trim()) {
      toast({ title: "Title required", variant: "destructive" });
      return;
    }

    if (questions.length === 0) {
      toast({ title: "Add questions", description: "Create at least one question before saving", variant: "destructive" });
      return;
    }

    const isAttemptLimited = limitMode === "limited";
    const normalizedAttemptLimit = isAttemptLimited ? Math.max(1, attemptLimit || 1) : null;
    const chosenIdentifier: AttemptIdentifier = isAttemptLimited ? attemptIdentifier : "either";

    if (isAttemptLimited && (!normalizedAttemptLimit || Number.isNaN(normalizedAttemptLimit))) {
      toast({ title: "Set attempt limit", description: "Provide how many attempts are allowed when enabling restrictions", variant: "destructive" });
      return;
    }

    if (formType === "quiz") {
      const hasInvalidBand = assessments.some((band) => !band.label.trim() || band.max_score < band.min_score);
      if (hasInvalidBand) {
        toast({ title: "Fix assessment bands", description: "Each band needs a label and max score that is greater than or equal to the min score", variant: "destructive" });
        return;
      }

      if (Number.isNaN(scoreThreshold) || scoreThreshold < 0 || scoreThreshold > 100) {
        toast({ title: "Invalid threshold", description: "Set a score threshold between 0 and 100", variant: "destructive" });
        return;
      }
    }

    setSaving(true);

    const buildAssessmentRows = (formIdValue: string) => {
      if (formType !== "quiz") return [] as Array<{ [key: string]: unknown }>;
      return assessments.map((band, index) => {
        const minScore = Math.max(0, band.min_score);
        const normalizedMax = Math.max(minScore, band.max_score);
        const cappedMax = maxScore > 0 ? Math.min(normalizedMax, maxScore) : normalizedMax;
        return {
          id: band.id,
          form_id: formIdValue,
          label: band.label.trim(),
          description: band.description.trim() || null,
          color: band.color.trim() || null,
          min_score: minScore,
          max_score: cappedMax,
          order_index: index,
        };
      });
    };

    const normalizedThreshold = formType === "quiz" ? Math.min(Math.max(Math.round(scoreThreshold), 0), 100) : null;
    const trimmedHighMessage = highScoreMessage.trim() || null;
    const trimmedLowMessage = lowScoreMessage.trim() || null;

    const formPayload = {
      title: title.trim(),
      description: description.trim() || null,
      thank_you_message: thankYouMessage.trim() || null,
      form_type: formType,
      max_score: formType === "quiz" ? maxScore : 0,
      attempt_limit: normalizedAttemptLimit,
      attempt_identifier: chosenIdentifier,
      score_threshold_percent: normalizedThreshold,
      high_score_message: formType === "quiz" ? trimmedHighMessage : null,
      low_score_message: formType === "quiz" ? trimmedLowMessage : null,
    };

    if (isEditing && activeFormId) {
      const { error: formUpdateError } = await supabase
        .from("forms")
        .update(formPayload)
        .eq("id", activeFormId);

      if (formUpdateError) {
        setSaving(false);
        toast({ title: "Failed to update form", description: formUpdateError.message, variant: "destructive" });
        return;
      }

      const currentQuestionIds = questions.map((question) => question.id);
      const questionsToDelete = existingQuestionIds.filter((id) => !currentQuestionIds.includes(id));
      if (questionsToDelete.length > 0) {
        const { error: deleteQuestionsError } = await supabase.from("form_questions").delete().in("id", questionsToDelete);
        if (deleteQuestionsError) {
          setSaving(false);
          toast({ title: "Failed to remove questions", description: deleteQuestionsError.message, variant: "destructive" });
          return;
        }
      }

      const questionRows = questions.map((question, index) => ({
        id: question.id,
        form_id: activeFormId,
        question_text: question.question_text,
        question_type: question.question_type,
        is_required: question.is_required,
        score: formType === "quiz" ? question.score : 0,
        order_index: index,
        help_text: question.help_text || null,
      }));

      if (questionRows.length > 0) {
        const { error: questionUpsertError } = await supabase.from("form_questions").upsert(questionRows, { onConflict: "id" });
        if (questionUpsertError) {
          setSaving(false);
          toast({ title: "Failed to save questions", description: questionUpsertError.message, variant: "destructive" });
          return;
        }
      }

      const optionRows = questions
        .filter((question) => question.question_type === "single_choice" || question.question_type === "multi_choice")
        .flatMap((question) =>
          question.options.map((option, index) => ({
            id: option.id,
            question_id: question.id,
            option_label: option.option_label,
            option_value: option.option_value || option.option_label,
            is_correct: formType === "quiz" ? option.is_correct : false,
            option_score: formType === "quiz" ? option.score : 0,
            order_index: index,
          })),
        );

      const currentOptionIds = optionRows.map((option) => option.id);
      const optionsToDelete = existingOptionIds.filter((id) => !currentOptionIds.includes(id));
      if (optionsToDelete.length > 0) {
        const { error: deleteOptionsError } = await supabase.from("question_options").delete().in("id", optionsToDelete);
        if (deleteOptionsError) {
          setSaving(false);
          toast({ title: "Failed to remove options", description: deleteOptionsError.message, variant: "destructive" });
          return;
        }
      }

      if (optionRows.length > 0) {
        const { error: optionUpsertError } = await supabase.from("question_options").upsert(optionRows, { onConflict: "id" });
        if (optionUpsertError) {
          setSaving(false);
          toast({ title: "Failed to save options", description: optionUpsertError.message, variant: "destructive" });
          return;
        }
      }

      if (activeFormId) {
        if (formType === "quiz") {
          const assessmentRows = buildAssessmentRows(activeFormId).filter((row) => row.label);
          const currentAssessmentIds = assessmentRows.map((row) => row.id as string);
          const assessmentsToDelete = existingAssessmentIds.filter((id) => !currentAssessmentIds.includes(id));

          if (assessmentsToDelete.length > 0) {
            const { error: deleteAssessmentsError } = await supabase.from("form_assessments").delete().in("id", assessmentsToDelete);
            if (deleteAssessmentsError) {
              setSaving(false);
              toast({ title: "Failed to remove assessments", description: deleteAssessmentsError.message, variant: "destructive" });
              return;
            }
          }

          if (assessmentRows.length > 0) {
            const { error: assessmentUpsertError } = await supabase.from("form_assessments").upsert(assessmentRows, { onConflict: "id" });
            if (assessmentUpsertError) {
              setSaving(false);
              toast({ title: "Failed to save assessments", description: assessmentUpsertError.message, variant: "destructive" });
              return;
            }
          }
        } else if (existingAssessmentIds.length > 0) {
          const { error: deleteAssessmentsError } = await supabase.from("form_assessments").delete().in("id", existingAssessmentIds);
          if (deleteAssessmentsError) {
            setSaving(false);
            toast({ title: "Failed to remove assessments", description: deleteAssessmentsError.message, variant: "destructive" });
            return;
          }
        }
      }

      setSaving(false);
      toast({ title: "Form updated", description: "Changes saved" });
      onSaved();
      onOpenChange(false);
      resetDialog();
      return;
    }

    const slugBase = slugify(title) || "form";
    const slug = `${slugBase}-${Math.random().toString(36).slice(2, 7)}`;
    const formId = uuid();

    const { error: formError } = await supabase.from("forms").insert({
      id: formId,
      ...formPayload,
      slug,
      is_active: true,
      created_by: userId,
    });

    if (formError) {
      setSaving(false);
      toast({ title: "Failed to create form", description: formError.message, variant: "destructive" });
      return;
    }

    const questionRows = questions.map((question, index) => ({
      id: question.id,
      form_id: formId,
      question_text: question.question_text,
      question_type: question.question_type,
      is_required: question.is_required,
      score: formType === "quiz" ? question.score : 0,
      order_index: index,
      help_text: question.help_text || null,
    }));

    const { error: questionError } = await supabase.from("form_questions").insert(questionRows);

    if (questionError) {
      setSaving(false);
      toast({ title: "Failed to save questions", description: questionError.message, variant: "destructive" });
      return;
    }

    const optionRows = questions
      .filter((question) => question.question_type === "single_choice" || question.question_type === "multi_choice")
      .flatMap((question) =>
        question.options.map((option, index) => ({
          id: option.id,
          question_id: question.id,
          option_label: option.option_label,
          option_value: option.option_value || option.option_label,
          is_correct: formType === "quiz" ? option.is_correct : false,
          option_score: formType === "quiz" ? option.score : 0,
          order_index: index,
        })),
      );

    if (optionRows.length > 0) {
      const { error: optionError } = await supabase.from("question_options").insert(optionRows);
      if (optionError) {
        setSaving(false);
        toast({ title: "Failed to save options", description: optionError.message, variant: "destructive" });
        return;
      }
    }

    if (formType === "quiz") {
      const assessmentRows = buildAssessmentRows(formId).filter((row) => row.label);
      if (assessmentRows.length > 0) {
        const { error: assessmentInsertError } = await supabase.from("form_assessments").insert(assessmentRows);
        if (assessmentInsertError) {
          setSaving(false);
          toast({ title: "Failed to save assessments", description: assessmentInsertError.message, variant: "destructive" });
          return;
        }
      }
    }

    setSaving(false);
    toast({ title: "Form created", description: "Share the generated link to collect responses" });
    onSaved();
    onOpenChange(false);
    resetDialog();
  };

  const actionLabel = editingId ? "Update question" : "Add question";
  const canAdvanceToQuestions = title.trim().length > 0;
  const builderHeadline = formType === "quiz" ? "Question builder" : "Field builder";
  const builderSubheadline =
    formType === "quiz"
      ? "Add text inputs, radio or checkbox questions and assign points."
      : "Add the prompts your respondents will answer.";
  const attemptIdentifierCopy: Record<AttemptIdentifier, string> = {
    email: "email address",
    phone: "mobile number",
    either: "email or mobile",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit form" : "Create a new form"}</DialogTitle>
          <DialogDescription>
            {isEditing ? "Update form details and questions before publishing again." : "Configure questions, scoring, and sharing options before publishing."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto pr-1">
          <div className="space-y-6">
          <div className="flex flex-col gap-3 md:flex-row">
            {steps.map((step, index) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setBuilderStep(step.id)}
                className={cn(
                  "flex-1 rounded-lg border p-4 text-left transition-colors",
                  builderStep === step.id ? "border-primary bg-primary/5" : "border-border",
                )}
              >
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs">
                    {index + 1}
                  </span>
                  Step {index + 1}
                </div>
                <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.description}</p>
              </button>
            ))}
          </div>

          {builderStep === 1 ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" placeholder="Customer feedback" value={title} onChange={(event) => setTitle(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" placeholder="Visible to participants" value={description} onChange={(event) => setDescription(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="thank-you">Thank you message</Label>
                <Textarea
                  id="thank-you"
                  placeholder="Thanks for participating! We'll email results soon."
                  value={thankYouMessage}
                  onChange={(event) => setThankYouMessage(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Form type</Label>
                <Select value={formType} onValueChange={(value) => setFormType(value as FormType)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select form type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="quiz">Quiz (scored)</SelectItem>
                    <SelectItem value="feedback">Feedback</SelectItem>
                    <SelectItem value="form">Simple form</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formType === "quiz" && (
                <div className="space-y-3 rounded-lg border p-4">
                  <div className="space-y-1">
                    <Label htmlFor="score-threshold">High score threshold (%)</Label>
                    <Input
                      id="score-threshold"
                      type="number"
                      min={0}
                      max={100}
                      value={scoreThreshold}
                      onChange={(event) => {
                        const nextValue = Number(event.target.value);
                        if (Number.isNaN(nextValue)) {
                          setScoreThreshold(0);
                          return;
                        }
                        setScoreThreshold(Math.min(Math.max(nextValue, 0), 100));
                      }}
                    />
                    <p className="text-xs text-muted-foreground">Participants scoring at or above this percentage see your success message.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="high-score-message">High score message</Label>
                    <Textarea
                      id="high-score-message"
                      value={highScoreMessage}
                      onChange={(event) => setHighScoreMessage(event.target.value)}
                      placeholder="You nailed it! Keep shining."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="low-score-message">Low score message</Label>
                    <Textarea
                      id="low-score-message"
                      value={lowScoreMessage}
                      onChange={(event) => setLowScoreMessage(event.target.value)}
                      placeholder="Need help? Reach us at..."
                    />
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label>Submission limit</Label>
                <Select
                  value={limitMode === "unlimited" ? "unlimited" : attemptIdentifier}
                  onValueChange={(value) => {
                    if (value === "unlimited") {
                      setLimitMode("unlimited");
                      return;
                    }
                    setLimitMode("limited");
                    setAttemptIdentifier(value as AttemptIdentifier);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose attempt policy" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unlimited">Unlimited attempts</SelectItem>
                    <SelectItem value="email">Limit by email</SelectItem>
                    <SelectItem value="phone">Limit by mobile</SelectItem>
                    <SelectItem value="either">Limit by email or mobile</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {limitMode === "limited" && (
                <div className="grid gap-4 md:grid-cols-[220px_1fr] items-end">
                  <div className="space-y-2">
                    <Label htmlFor="attempt-limit-count">Attempts allowed</Label>
                    <Input
                      id="attempt-limit-count"
                      type="number"
                      min={1}
                      value={attemptLimit}
                      onChange={(event) => setAttemptLimit(Math.max(1, Number(event.target.value) || 1))}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Each {attemptIdentifierCopy[attemptIdentifier]} can submit up to {attemptLimit} time{attemptLimit > 1 ? "s" : ""}.
                  </p>
                </div>
              )}
              {formType === "quiz" && (
                <>
                  <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                    Total score: <span className="font-semibold">{maxScore}</span>
                  </div>
                  <div className="space-y-3 rounded-lg border p-4">
                    <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
                      <div>
                        <Label className="text-base">Assessment bands</Label>
                        <p className="text-sm text-muted-foreground">Map score ranges to levels like Beginner or Expert.</p>
                      </div>
                      <Button variant="outline" size="sm" onClick={addAssessmentBand}>
                        <Plus className="h-4 w-4" /> Band
                      </Button>
                    </div>
                    {assessments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No assessments yet. Add bands to show dynamic feedback on the thank-you page.</p>
                    ) : (
                      <div className="space-y-3">
                        {assessments.map((band, index) => (
                          <div key={band.id} className="rounded-lg border p-3 space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-sm font-semibold">Band {index + 1}</p>
                              <Button variant="ghost" size="sm" onClick={() => removeAssessmentBand(band.id)}>
                                <Trash className="h-4 w-4" /> Remove
                              </Button>
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                              <div className="space-y-2">
                                <Label>Label</Label>
                                <Input value={band.label} onChange={(event) => handleAssessmentChange(band.id, "label", event.target.value)} placeholder="Beginner" />
                              </div>
                              <div className="space-y-2">
                                <Label>Highlight color</Label>
                                <Input value={band.color} onChange={(event) => handleAssessmentChange(band.id, "color", event.target.value)} placeholder="#2563EB" />
                              </div>
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                              <div className="space-y-2">
                                <Label>Min score</Label>
                                <Input
                                  type="number"
                                  min={0}
                                  value={band.min_score}
                                  onChange={(event) => handleAssessmentChange(band.id, "min_score", Number(event.target.value))}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Max score</Label>
                                <Input
                                  type="number"
                                  min={0}
                                  value={band.max_score}
                                  onChange={(event) => handleAssessmentChange(band.id, "max_score", Number(event.target.value))}
                                />
                              </div>
                            </div>
                            <div className="space-y-2">
                              <Label>Description</Label>
                              <Input
                                placeholder="Shown on the thank-you page"
                                value={band.description}
                                onChange={(event) => handleAssessmentChange(band.id, "description", event.target.value)}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">{builderHeadline}</h3>
                    <p className="text-sm text-muted-foreground">{builderSubheadline}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setBuilderStep(1)}>
                      ← Back
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCurrentQuestion(createEmptyQuestion(questions.length));
                        setEditingId(null);
                      }}
                    >
                      Reset
                    </Button>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label>Question</Label>
                    <Textarea placeholder="Enter the question prompt" value={currentQuestion.question_text} onChange={(event) => setCurrentQuestion((prev) => ({ ...prev, question_text: event.target.value }))} />
                  </div>
                  <div className={`grid gap-3 ${formType === "quiz" ? "md:grid-cols-2" : "md:grid-cols-1"}`}>
                    <div className="space-y-2">
                      <Label>Type</Label>
                      <Select value={currentQuestion.question_type} onValueChange={(value) => handleQuestionTypeChange(value as QuestionType)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="single_choice">Single answer</SelectItem>
                          <SelectItem value="multi_choice">Multiple answers</SelectItem>
                          <SelectItem value="short_text">Single line text</SelectItem>
                          <SelectItem value="long_text">Paragraph text</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {formType === "quiz" ? (
                      <div className="space-y-2">
                        <Label>Score</Label>
                        <Input type="number" min={0} value={currentQuestion.score} onChange={(event) => setCurrentQuestion((prev) => ({ ...prev, score: Number(event.target.value) }))} />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-2 text-sm">
                      <Checkbox checked={currentQuestion.is_required} onCheckedChange={(checked) => setCurrentQuestion((prev) => ({ ...prev, is_required: Boolean(checked) }))} />
                      Mandatory
                    </Label>
                    <Input placeholder="Help text (optional)" value={currentQuestion.help_text ?? ""} onChange={(event) => setCurrentQuestion((prev) => ({ ...prev, help_text: event.target.value }))} />
                  </div>
                </div>

                {(currentQuestion.question_type === "single_choice" || currentQuestion.question_type === "multi_choice") && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label>Options</Label>
                      <Button variant="outline" size="sm" onClick={appendOption}>
                        <Plus className="h-4 w-4" /> Option
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {currentQuestion.options.map((option) => (
                        <div key={option.id} className="flex flex-wrap items-center gap-2">
                          {formType === "quiz" ? (
                            <Checkbox
                              checked={option.is_correct}
                              onCheckedChange={(checked) =>
                                handleOptionChange(option.id, "is_correct", Boolean(checked))
                              }
                            />
                          ) : (
                            <span className="w-4 text-center text-muted-foreground">•</span>
                          )}
                          <Input
                            placeholder="Option label"
                            className="flex-1 min-w-[140px]"
                            value={option.option_label}
                            onChange={(event) => handleOptionChange(option.id, "option_label", event.target.value)}
                          />
                          {formType === "quiz" ? (
                            <Input
                              type="number"
                              min={0}
                              className="w-24"
                              value={option.score}
                              onChange={(event) => handleOptionChange(option.id, "score", Number(event.target.value))}
                              placeholder="Score"
                            />
                          ) : null}
                          <Button variant="ghost" size="icon" onClick={() => removeOption(option.id)}>
                            <Trash className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                    {formType === "quiz" && (
                      <p className="text-xs text-muted-foreground">Tick the correct option(s) to auto-score quizzes.</p>
                    )}
                  </div>
                )}

                <Button onClick={handleAddQuestion} className="w-full gap-2">
                  {editingId ? <Edit3 className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {actionLabel}
                </Button>
              </div>
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-semibold">Questions ({questions.length})</h3>
                  <p className="text-sm text-muted-foreground">Click edit to modify an existing question.</p>
                </div>
                <ScrollArea className="h-[520px] pr-3">
                  <div className="space-y-3">
                    {questions.length === 0 && <p className="text-sm text-muted-foreground">No questions added yet.</p>}
                    {questions.map((question) => (
                      <div key={question.id} className="rounded-lg border p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="capitalize text-xs">
                            {question.question_type.replace("_", " ")}
                          </Badge>
                          {question.is_required && (
                            <Badge variant="secondary" className="text-xs">
                              Required
                            </Badge>
                          )}
                          {formType === "quiz" && <Badge variant="secondary">{calculateQuestionMaxScore(question)} pts</Badge>}
                        </div>
                        <p className="font-medium">{question.question_text}</p>
                        {question.question_type === "single_choice" || question.question_type === "multi_choice" ? (
                          <ul className="list-disc pl-5 text-sm text-muted-foreground">
                            {question.options.map((option) => (
                              <li key={option.id} className={formType === "quiz" && option.is_correct ? "text-primary" : ""}>
                                {option.option_label}
                                {formType === "quiz" && option.is_correct ? (
                                  <span className="ml-2 text-xs text-muted-foreground">({option.score} pts)</span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-sm text-muted-foreground">{question.question_type === "short_text" ? "Short text" : "Paragraph"} response</p>
                        )}
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" className="gap-2" onClick={() => handleEditQuestion(question)}>
                            <Edit3 className="h-4 w-4" /> Edit
                          </Button>
                          <Button variant="ghost" size="sm" className="gap-2" onClick={() => handleDeleteQuestion(question.id)}>
                            <Trash className="h-4 w-4" /> Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            </div>
          )}
          </div>
        </div>
        <div className="flex-shrink-0 border-t border-border bg-background pt-4">
          {builderStep === 1 ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <div className="flex flex-col items-stretch gap-1">
                <Button onClick={() => setBuilderStep(2)} disabled={!canAdvanceToQuestions}>
                  Next: Questions
                </Button>
                {!canAdvanceToQuestions && <p className="text-xs text-muted-foreground text-center">Add a title to continue.</p>}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                {questions.length === 0 ? "Add at least one question to continue" : `${questions.length} question${questions.length > 1 ? "s" : ""} ready`}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button variant="outline" onClick={() => setBuilderStep(1)} disabled={saving}>
                  Back to details
                </Button>
                <Button onClick={handleSaveForm} disabled={saving || questions.length === 0} className="gap-2">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {isEditing ? "Update form" : "Save form"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

const createEmptyOption = (order: number): OptionDraft => ({
  id: uuid(),
  option_label: "",
  option_value: "",
  is_correct: false,
  order_index: order,
  score: 0,
});

const createEmptyQuestion = (order: number): QuestionDraft => ({
  id: uuid(),
  question_text: "",
  question_type: "single_choice",
  is_required: true,
  score: 1,
  help_text: "",
  order_index: order,
  options: [createEmptyOption(0), createEmptyOption(1)],
});

const createEmptyAssessment = (order: number): AssessmentDraft => ({
  id: uuid(),
  label: "",
  description: "",
  min_score: 0,
  max_score: 0,
  color: "",
  order_index: order,
});

export default AdminDashboard;
