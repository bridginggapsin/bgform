import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { Brain, Target, TrendingUp, Shield } from "lucide-react";
import logo from "@/assets/logo.png";
import { supabase } from "@/integrations/supabase/client";

export default function Home() {
  const navigate = useNavigate();
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.toLowerCase();

  useEffect(() => {
    const handleSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const sessionUser = session?.user;
      if (sessionUser && (!adminEmail || sessionUser.email?.toLowerCase() === adminEmail)) {
        navigate("/admin", { replace: true });
      }
    };

    handleSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user;
      if (sessionUser && (!adminEmail || sessionUser.email?.toLowerCase() === adminEmail)) {
        navigate("/admin", { replace: true });
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, adminEmail]);

  return (
    <Layout>
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto text-center space-y-12">
          {/* Hero Section */}
          <div className="space-y-6 animate-fade-in">
            <div className="flex justify-center">
              <img src={logo} alt="Bridging Gaps" className="h-16 w-auto" />
            </div>
            <h1 className="text-5xl md:text-6xl font-bold tracking-tight">
              Build quizzes & collect feedback
            </h1>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Share unique URLs for every quiz or form. Respondents only enter their name and contact
              details—no login required.
            </p>
            <Button
              onClick={() => navigate("/auth")}
              size="lg"
              className="text-lg px-8 py-6 hover:scale-105 transition-transform shadow-lg"
            >
              Admin Login
            </Button>
          </div>

          {/* Features */}
          <div className="grid md:grid-cols-3 gap-6 mt-16">
            <Card className="border-2 hover:border-primary transition-colors">
              <CardContent className="pt-6 text-center space-y-4">
                <div className="w-12 h-12 bg-success-light rounded-full flex items-center justify-center mx-auto">
                  <Brain className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Diverse Questions</h3>
                <p className="text-sm text-muted-foreground">
                  Test your knowledge across multiple subjects and difficulty levels
                </p>
              </CardContent>
            </Card>

            <Card className="border-2 hover:border-primary transition-colors">
              <CardContent className="pt-6 text-center space-y-4">
                <div className="w-12 h-12 bg-success-light rounded-full flex items-center justify-center mx-auto">
                  <Target className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Instant Feedback</h3>
                <p className="text-sm text-muted-foreground">
                  Get immediate results and see how well you performed
                </p>
              </CardContent>
            </Card>

            <Card className="border-2 hover:border-primary transition-colors">
              <CardContent className="pt-6 text-center space-y-4">
                <div className="w-12 h-12 bg-success-light rounded-full flex items-center justify-center mx-auto">
                  <TrendingUp className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">Track Progress</h3>
                <p className="text-sm text-muted-foreground">
                  View your quiz history and monitor your improvement over time
                </p>
              </CardContent>
            </Card>
          </div>
          <Card className="mt-20 border-2">
            <CardContent className="py-10 space-y-4">
              <div className="flex justify-center">
                <Shield className="h-10 w-10 text-primary" />
              </div>
              <h2 className="text-3xl font-semibold">Admins only</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">
                Access to create, edit, or share forms is restricted to authorized Bridging Gaps admins.
                Use the button above to log in, manage quizzes, and copy participant URLs.
              </p>
              <div>
                <Button onClick={() => navigate("/auth")} size="lg" className="gap-2">
                  Admin Login
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}