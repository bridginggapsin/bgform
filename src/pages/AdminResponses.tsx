import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { FormRecord } from "@/types/forms";
import type { User } from "@supabase/supabase-js";
import { format } from "date-fns";
import { Loader2, ArrowLeft, Users, Search, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";

interface ResponseSummary {
  id: string;
  respondent_name: string;
  respondent_email: string | null;
  respondent_phone: string | null;
  score: number | null;
  max_score: number | null;
  submitted_at: string;
}

const PAGE_SIZE = 10;

const AdminResponses = () => {
  const { formId } = useParams<{ formId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [form, setForm] = useState<FormRecord | null>(null);
  const [responses, setResponses] = useState<ResponseSummary[]>([]);
  const [loadingForm, setLoadingForm] = useState(true);
  const [loadingResponses, setLoadingResponses] = useState(true);
  const [page, setPage] = useState(1);
  const [totalResponses, setTotalResponses] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ResponseSummary | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, formId]);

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

  const fetchResponses = useCallback(async () => {
    if (!formId || !user || !isAdmin) return;
    setLoadingResponses(true);

    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase
      .from("form_responses")
      .select("id, respondent_name, respondent_email, respondent_phone, score, max_score, submitted_at", { count: "exact" })
      .eq("form_id", formId);

    if (debouncedSearch) {
      const sanitized = debouncedSearch.replace(/,/g, "");
      const term = `%${sanitized}%`;
      query = query.or(`respondent_name.ilike.${term},respondent_email.ilike.${term},respondent_phone.ilike.${term}`);
    }

    query = query.order("submitted_at", { ascending: false }).range(from, to);

    const { data, error, count } = await query;

    if (error) {
      toast({ title: "Unable to load responses", description: error.message, variant: "destructive" });
      setResponses([]);
      setTotalResponses(0);
      setLoadingResponses(false);
      return;
    }

    const total = count ?? 0;
    const maxPages = total === 0 ? 1 : Math.ceil(total / PAGE_SIZE);
    if (total > 0 && page > maxPages) {
      setPage(maxPages);
      setLoadingResponses(false);
      return;
    }

    setResponses((data as ResponseSummary[]) ?? []);
    setTotalResponses(total);
    setLoadingResponses(false);
  }, [formId, user, isAdmin, toast, debouncedSearch, page]);

  const handleDeleteResponse = useCallback(async () => {
    if (!formId || !pendingDelete) return;
    setDeletingId(pendingDelete.id);
    const { error } = await supabase
      .from("form_responses")
      .delete()
      .eq("id", pendingDelete.id)
      .eq("form_id", formId);

    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Response deleted", description: `${pendingDelete.respondent_name || "Submission"} removed.` });
      await fetchResponses();
    }

    setDeletingId(null);
    setPendingDelete(null);
  }, [formId, pendingDelete, toast, fetchResponses]);

  useEffect(() => {
    if (isAdmin) {
      fetchForm();
      fetchResponses();
    }
  }, [isAdmin, fetchForm, fetchResponses]);

  const hasSearch = debouncedSearch.length > 0;
  const showingFrom = totalResponses === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const showingTo = totalResponses === 0 ? 0 : Math.min(totalResponses, page * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(totalResponses / PAGE_SIZE) || 0);
  const canGoPrev = page > 1;
  const canGoNext = page < totalPages && totalResponses > 0;
  const emptyListCopy = hasSearch ? "No participants match your search." : "Share the public link to start collecting responses.";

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
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-muted-foreground flex items-center gap-2">
              <Button variant="ghost" size="sm" className="px-0 h-auto gap-2" onClick={() => navigate("/admin")}>
                <ArrowLeft className="h-4 w-4" />
                Back to forms
              </Button>
            </p>
            <h1 className="text-3xl font-bold">{form?.title ?? "Form responses"}</h1>
            <p className="text-muted-foreground">Track every participant submission.</p>
          </div>
          <Button variant="outline" onClick={() => fetchResponses()} disabled={loadingResponses} className="gap-2">
            {loadingResponses ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />} Refresh
          </Button>
        </div>

        {loadingForm ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading form details...
          </div>
        ) : !form ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">We could not find this form.</CardContent>
          </Card>
        ) : null}

        {form ? (
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>Participants</CardTitle>
                  <CardDescription>
                    {totalResponses === 0
                      ? hasSearch
                        ? "No participants match your search."
                        : "No submissions yet."
                      : `${totalResponses} response${totalResponses === 1 ? "" : "s"} collected.`}
                  </CardDescription>
                </div>
                <div className="relative w-full max-w-sm">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Search name, email, or phone"
                    aria-label="Search responses"
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {loadingResponses ? (
                <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading responses...
                </div>
              ) : responses.length === 0 ? (
                <p className="text-muted-foreground">{emptyListCopy}</p>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-3">
                    {responses.map((response) => (
                      <div
                        key={response.id}
                        role="button"
                        tabIndex={0}
                        className="w-full rounded-lg border p-4 transition hover:bg-accent focus:outline-none focus-visible:ring"
                        onClick={() => navigate(`/admin/forms/${form.id}/responses/${response.id}`)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            navigate(`/admin/forms/${form.id}/responses/${response.id}`);
                          }
                        }}
                      >
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                          <div>
                            <p className="font-semibold">{response.respondent_name || "Anonymous"}</p>
                            <p className="text-sm text-muted-foreground">
                              {response.respondent_email || response.respondent_phone || "No contact provided"}
                            </p>
                          </div>
                          <div className="flex flex-col gap-1 text-sm text-muted-foreground md:text-right">
                            <p>{format(new Date(response.submitted_at), "PPpp")}</p>
                            {form.form_type === "quiz" && typeof response.score === "number" && typeof response.max_score === "number" ? (
                              <p className="font-semibold text-foreground">
                                {response.score} / {response.max_score}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="mt-3 flex justify-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={(event) => {
                              event.stopPropagation();
                              setPendingDelete(response);
                            }}
                          >
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <p className="text-sm text-muted-foreground">
                      Showing {showingFrom}-{showingTo} of {totalResponses}
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                        disabled={!canGoPrev || loadingResponses}
                      >
                        <ChevronLeft className="h-4 w-4" /> Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1"
                        onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                        disabled={!canGoNext || loadingResponses}
                      >
                        Next <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}

        <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && !deletingId && setPendingDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this response?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes the submission and all recorded answers for {pendingDelete?.respondent_name || "this participant"}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={!!deletingId}>Cancel</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={handleDeleteResponse} disabled={!!deletingId}>
                {deletingId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />} Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Layout>
  );
};

export default AdminResponses;
