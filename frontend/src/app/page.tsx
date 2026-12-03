"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Database,
  Globe,
  MonitorPlay,
  RefreshCw,
  Send,
  Server,
  Terminal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AgentMode,
  ApiError,
  EchoChatResponse,
  fetchHealth,
  HealthResponse,
  sendEchoMessage,
} from "@/lib/api";

const MODES: { id: AgentMode; label: string; hint: string }[] = [
  { id: "chat", label: "Chat", hint: "Conversational reasoning" },
  { id: "surf", label: "Web Surf", hint: "Live search & page reading" },
  { id: "automate", label: "Automate", hint: "Browser actions & workflows" },
];

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const [mode, setMode] = useState<AgentMode>("chat");
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [responses, setResponses] = useState<EchoChatResponse[]>([]);

  const loadHealth = useCallback(async () => {
    setCheckingHealth(true);
    setHealthError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setHealthError(
        err instanceof ApiError ? err.message : "Failed to reach backend."
      );
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setHealth(null);
          setHealthError(
            err instanceof ApiError ? err.message : "Failed to reach backend."
          );
        }
      })
      .finally(() => {
        if (active) setCheckingHealth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setChatError(null);
    try {
      const res = await sendEchoMessage(trimmed, mode);
      setResponses((prev) => [res, ...prev]);
      setPrompt("");
    } catch (err) {
      setChatError(
        err instanceof ApiError ? err.message : "Unable to send test prompt."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight">Kestrel AI</span>
                <Badge variant="secondary">Foundation v0.1</Badge>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                AI Chatbot • Internet Surfing • Browser Automation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {checkingHealth ? (
              <Badge variant="secondary">Checking API…</Badge>
            ) : health ? (
              <>
                <Badge variant="success">API Online</Badge>
                <Badge
                  variant={
                    health.database === "connected" ? "success" : "warning"
                  }
                >
                  MongoDB: {health.database}
                </Badge>
              </>
            ) : (
              <Badge variant="destructive">API Offline</Badge>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadHealth()}
              disabled={checkingHealth}
              aria-label="Refresh backend status"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${checkingHealth ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
        {/* Hero */}
        <section className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Kestrel AI Monorepo Foundation
          </h1>
          <p className="max-w-2xl text-sm text-slate-600 sm:text-base dark:text-slate-400">
            Next.js (TypeScript + Tailwind CSS + shadcn/ui) frontend connected to
            a modular Python FastAPI backend and MongoDB Atlas persistence layer.
          </p>
        </section>

        {/* Health Error Banner if Backend is Unreachable */}
        {healthError && (
          <Card className="border-red-500/40 bg-red-500/5">
            <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-red-700 dark:text-red-300">
                <strong>Backend connection issue:</strong> {healthError}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadHealth()}
              >
                Retry
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Architecture Overview Grid */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <Bot className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                <Badge variant="secondary">Planned</Badge>
              </div>
              <CardTitle className="pt-2 text-base">AI Chat Engine</CardTitle>
              <CardDescription>
                Streaming conversations, memory, and tool-calling orchestration.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <Globe className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                <Badge variant="secondary">Planned</Badge>
              </div>
              <CardTitle className="pt-2 text-base">Internet Surfing</CardTitle>
              <CardDescription>
                Live web search, article extraction, and grounded citations.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <MonitorPlay className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                <Badge variant="secondary">Planned</Badge>
              </div>
              <CardTitle className="pt-2 text-base">
                Browser Automation
              </CardTitle>
              <CardDescription>
                Headless browser navigation, form filling, and task runners.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <Database className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                <Badge
                  variant={
                    health?.database === "connected" ? "success" : "warning"
                  }
                >
                  {health?.database ?? "unknown"}
                </Badge>
              </div>
              <CardTitle className="pt-2 text-base">MongoDB Atlas</CardTitle>
              <CardDescription>
                {health?.database === "connected"
                  ? "Connected and ready for sessions and task logs."
                  : health?.database_detail ||
                    "Set MONGODB_URI in backend/.env to enable persistence."}
              </CardDescription>
            </CardHeader>
          </Card>
        </section>

        {/* Foundation Test Console */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Terminal className="h-5 w-5" />
                <CardTitle className="text-lg">
                  Backend Connectivity Console
                </CardTitle>
              </div>
              <CardDescription>
                Send a test payload to <code className="font-mono text-xs">/api/v1/chat/echo</code>{" "}
                to verify Next.js ↔ FastAPI communication.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                {MODES.map((m) => (
                  <Button
                    key={m.id}
                    type="button"
                    size="sm"
                    variant={mode === m.id ? "default" : "outline"}
                    onClick={() => setMode(m.id)}
                  >
                    {m.label}
                  </Button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="flex gap-2">
                <Input
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={`Test ${mode} mode (e.g. "Summarize latest AI news")…`}
                  disabled={sending}
                />
                <Button type="submit" disabled={sending || !prompt.trim()}>
                  <Send className="h-4 w-4" />
                  <span>{sending ? "Sending…" : "Send"}</span>
                </Button>
              </form>

              {chatError && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {chatError}
                </p>
              )}

              <div className="flex flex-col gap-2">
                {responses.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    No test messages sent yet. Submit a prompt above to verify the
                    FastAPI endpoint.
                  </div>
                ) : (
                  responses.map((item, idx) => (
                    <div
                      key={`${item.timestamp}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <Badge variant="secondary">{item.mode}</Badge>
                        <span className="font-mono text-xs text-slate-500">
                          {item.persisted ? "Saved to MongoDB" : "In-memory"}
                        </span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200">
                        {item.reply}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Runtime Diagnostics */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Server className="h-5 w-5" />
                <CardTitle className="text-lg">Runtime Diagnostics</CardTitle>
              </div>
              <CardDescription>
                Live metadata reported by the FastAPI health endpoint.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Service
                </span>
                <span className="font-medium">
                  {health?.service ?? "Unavailable"}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Version
                </span>
                <span className="font-mono">{health?.version ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Environment
                </span>
                <span className="font-mono">{health?.environment ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  API Docs
                </span>
                <a
                  href="http://localhost:8000/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs underline underline-offset-4 hover:text-slate-900 dark:hover:text-white"
                >
                  localhost:8000/docs
                </a>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
