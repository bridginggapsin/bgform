import { ReactNode, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import logo from "@/assets/logo.png";
import { LogOut, Trophy } from "lucide-react";
import type { User } from "@supabase/supabase-js";

interface LayoutProps {
  children: ReactNode;
  user?: User | null;
}

export const Layout = ({ children, user }: LayoutProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [sessionUser, setSessionUser] = useState<User | null>(user ?? null);
  const [loggingOut, setLoggingOut] = useState(false);
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.toLowerCase();

  useEffect(() => {
    setSessionUser(user ?? null);

    if (user) {
      return;
    }

    let isMounted = true;

    const loadSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (isMounted) {
        setSessionUser(session?.user ?? null);
      }
    };

    loadSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSessionUser(nextSession?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [user]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      setSessionUser(null);
      navigate("/auth");
      setLoggingOut(false);
      return;
    }

    const attemptSignOut = async (options?: { scope?: "global" | "local" }) => supabase.auth.signOut(options);
    const isForbidden = (err: unknown) => {
      if (!err || typeof err !== "object") return false;
      const status = (err as { status?: number }).status;
      const message = (err as { message?: string }).message?.toLowerCase() ?? "";
      return status === 403 || message.includes("403");
    };

    let { error } = await attemptSignOut({ scope: "local" });
    if (error && isForbidden(error)) {
      const fallback = await attemptSignOut();
      error = fallback.error;
    }

    if (error) {
      toast({
        title: "Unable to logout",
        description: error.message || "Please try again",
        variant: "destructive",
      });
      setLoggingOut(false);
      return;
    }

    toast({ title: "Success", description: "Logged out successfully" });
    setSessionUser(null);
    navigate("/auth");
    setLoggingOut(false);
  };

  const currentUser = user ?? sessionUser;
  const isAdmin = currentUser
    ? !adminEmail || currentUser.email?.toLowerCase() === adminEmail
    : false;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <nav className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 transition-transform hover:scale-105">
            <img src={logo} alt="Bridging Gaps" className="h-10 w-auto" />
          </Link>
          
          <div className="flex items-center gap-3">
            {isAdmin ? (
              <>
                <Link to="/admin">
                  <Button variant="ghost" size="sm" className="gap-2">
                    <Trophy className="h-4 w-4" />
                    Dashboard
                  </Button>
                </Link>
                <span className="text-sm text-muted-foreground hidden sm:inline">
                  {currentUser?.email}
                </span>
                <Button onClick={handleLogout} variant="outline" size="sm" className="gap-2" disabled={loggingOut}>
                  <LogOut className="h-4 w-4" />
                  {loggingOut ? "Logging out" : "Logout"}
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </nav>
      
      <main className="flex-1">
        {children}
      </main>
      
      <footer className="border-t border-border bg-card/30 py-6 mt-auto">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          © 2025 Bridging Gaps™. All rights reserved.
        </div>
      </footer>
    </div>
  );
};