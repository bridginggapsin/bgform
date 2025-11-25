import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Home from "./pages/Home";
import Auth from "./pages/Auth";
import Quiz from "./pages/Quiz";
import AdminDashboard from "./pages/AdminDashboard";
import AdminResponses from "./pages/AdminResponses";
import AdminResponseDetail from "./pages/AdminResponseDetail";
import NotFound from "./pages/NotFound";
import ThankYou from "./pages/ThankYou";
import ViewAnswers from "./pages/ViewAnswers";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/forms/:slug" element={<Quiz />} />
          <Route path="/forms/:slug/thank-you" element={<ThankYou />} />
          <Route path="/forms/:slug/responses/:responseId" element={<ViewAnswers />} />
          <Route path="/quiz/:slug" element={<Quiz />} />
          <Route path="/quiz" element={<Navigate to="/" replace />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/forms/:formId/responses" element={<AdminResponses />} />
          <Route path="/admin/forms/:formId/responses/:responseId" element={<AdminResponseDetail />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
