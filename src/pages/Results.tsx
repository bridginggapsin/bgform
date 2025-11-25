import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { format } from "date-fns";
import { Trophy, Calendar, Target, Loader2 } from "lucide-react";

interface Result {
  id: string;
  score: number;
  total_questions: number;
  created_at: string;
}

export default function Results() {
  const [user, setUser] = useState<User | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        if (!session) {
          navigate("/auth");
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (!session) {
        navigate("/auth");
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => {
    const fetchResults = async () => {
      if (!user) return;

      const { data, error } = await supabase
        .from("results")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (!error && data) {
        setResults(data);
      }
      setLoading(false);
    };

    if (user) {
      fetchResults();
    }
  }, [user]);

  const getScoreColor = (score: number, total: number) => {
    const percentage = (score / total) * 100;
    if (percentage >= 80) return "text-success";
    if (percentage >= 60) return "text-primary";
    return "text-destructive";
  };

  const getBadgeColor = (score: number, total: number) => {
    const percentage = (score / total) * 100;
    if (percentage >= 80) return "bg-success-light border-success";
    if (percentage >= 60) return "bg-accent border-primary";
    return "bg-destructive/10 border-destructive";
  };

  if (loading) {
    return (
      <Layout user={user}>
        <div className="container mx-auto px-4 py-16 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout user={user}>
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold mb-2">Your Results</h1>
              <p className="text-muted-foreground">
                Track your quiz performance over time
              </p>
            </div>
            <Button onClick={() => navigate("/quiz")} size="lg">
              Take New Quiz
            </Button>
          </div>

          {results.length === 0 ? (
            <Card className="border-2 border-dashed">
              <CardContent className="pt-12 pb-12 text-center space-y-4">
                <Trophy className="h-16 w-16 text-muted-foreground mx-auto" />
                <div>
                  <h3 className="text-xl font-semibold mb-2">No results yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Take your first quiz to see your results here
                  </p>
                  <Button onClick={() => navigate("/quiz")}>Start Quiz</Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4">
              {results.map((result, index) => {
                const percentage = Math.round(
                  (result.score / result.total_questions) * 100
                );
                return (
                  <Card
                    key={result.id}
                    className={`border-2 transition-all hover:shadow-lg ${
                      index === 0 ? "ring-2 ring-primary/20" : ""
                    }`}
                  >
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <CardTitle className="text-lg">
                              {format(new Date(result.created_at), "PPP")}
                            </CardTitle>
                            {index === 0 && (
                              <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full">
                                Latest
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {format(new Date(result.created_at), "p")}
                          </p>
                        </div>
                        <div
                          className={`px-4 py-2 rounded-lg border-2 ${getBadgeColor(
                            result.score,
                            result.total_questions
                          )}`}
                        >
                          <div className="text-center">
                            <div
                              className={`text-2xl font-bold ${getScoreColor(
                                result.score,
                                result.total_questions
                              )}`}
                            >
                              {percentage}%
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Score
                            </div>
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-6">
                        <div className="flex items-center gap-2">
                          <Target className="h-5 w-5 text-primary" />
                          <div>
                            <p className="text-sm font-medium">
                              {result.score} / {result.total_questions}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Correct Answers
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}