export type AgentMode = "chat" | "surf" | "automate";
export type ProviderChoice = "auto" | "openai" | "ollama";

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  database: "connected" | "disconnected";
  database_detail?: string | null;
}

export interface EchoChatResponse {
  reply: string;
  mode: AgentMode;
  persisted: boolean;
  timestamp: string;
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface UserSession {
  user_id: string;
  email: string;
  display_name: string;
  token: string;
}

export interface ConversationSummary {
  id: string;
  owner_id: string;
  title: string;
  provider: string;
  model?: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface PersistedMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  provider?: string | null;
  model?: string | null;
  created_at: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: PersistedMessage[];
}

export interface StreamMeta {
  conversationId?: string | null;
  selectedProvider: ProviderChoice;
  actualProvider: "openai" | "ollama";
  model: string;
  fallbackUsed: boolean;
  fallbackReason?: string | null;
}

export interface StreamChatCallbacks {
  onMeta?: (meta: StreamMeta) => void;
  onDelta: (text: string) => void;
  onDone?: (meta: StreamMeta & { persisted: boolean }) => void;
  signal?: AbortSignal;
  conversationId?: string | null;
  provider?: ProviderChoice;
  model?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = "api_error") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      `Unable to reach Kestrel AI backend at ${API_BASE_URL}. Ensure FastAPI is running.`,
      0,
      "network_error"
    );
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data?.error?.message || `Request failed with status ${response.status}`;
    const code = data?.error?.code || "http_error";
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/api/v1/health");
}

export async function loginSession(
  email: string,
  displayName?: string,
  authProvider: "email" | "google" | "passkey" = "email"
): Promise<UserSession> {
  return request<UserSession>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      ...(displayName ? { display_name: displayName } : {}),
      auth_provider: authProvider,
    }),
  });
}

export async function logoutSession(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>("/api/v1/auth/logout", {
    method: "POST",
  });
}

export async function listConversations(): Promise<ConversationSummary[]> {
  return request<ConversationSummary[]>("/api/v1/conversations");
}

export async function createConversation(
  title = "New conversation"
): Promise<ConversationSummary> {
  return request<ConversationSummary>("/api/v1/conversations", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export async function getConversation(
  conversationId: string
): Promise<ConversationDetail> {
  return request<ConversationDetail>(`/api/v1/conversations/${conversationId}`);
}

export async function renameConversation(
  conversationId: string,
  title: string
): Promise<ConversationSummary> {
  return request<ConversationSummary>(`/api/v1/conversations/${conversationId}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function deleteConversation(
  conversationId: string
): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/v1/conversations/${conversationId}`, {
    method: "DELETE",
  });
}

export async function sendEchoMessage(
  message: string,
  mode: AgentMode
): Promise<EchoChatResponse> {
  return request<EchoChatResponse>("/api/v1/chat/echo", {
    method: "POST",
    body: JSON.stringify({ message, mode }),
  });
}

function parseMeta(parsed: Record<string, unknown>): StreamMeta {
  return {
    conversationId:
      typeof parsed.conversation_id === "string" ? parsed.conversation_id : null,
    selectedProvider:
      parsed.selected_provider === "openai" ||
      parsed.selected_provider === "ollama"
        ? parsed.selected_provider
        : "auto",
    actualProvider: parsed.actual_provider === "ollama" ? "ollama" : "openai",
    model: typeof parsed.model === "string" ? parsed.model : "",
    fallbackUsed: Boolean(parsed.fallback_used),
    fallbackReason:
      typeof parsed.fallback_reason === "string" ? parsed.fallback_reason : null,
  };
}

export async function streamChatMessage(
  message: string,
  history: ChatHistoryItem[],
  callbacks: StreamChatCallbacks
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/chat/stream`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        message,
        history,
        ...(callbacks.conversationId
          ? { conversation_id: callbacks.conversationId }
          : {}),
        ...(callbacks.provider ? { provider: callbacks.provider } : {}),
        ...(callbacks.model ? { model: callbacks.model } : {}),
      }),
      signal: callbacks.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    throw new ApiError(
      `Unable to reach Kestrel AI backend at ${API_BASE_URL}. Ensure FastAPI is running.`,
      0,
      "network_error"
    );
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const errMessage =
      data?.error?.message || `Request failed with status ${response.status}`;
    const code = data?.error?.code || "http_error";
    throw new ApiError(errMessage, response.status, code);
  }

  if (!response.body) {
    throw new ApiError("Streaming response body is empty.", 500, "empty_stream");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) continue;
      const rawData = dataLines.join("\n");
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawData) as Record<string, unknown>;
      } catch {
        continue;
      }

      if (eventName === "meta") {
        callbacks.onMeta?.(parseMeta(parsed));
      } else if (eventName === "delta" && typeof parsed.text === "string") {
        callbacks.onDelta(parsed.text);
      } else if (eventName === "done") {
        callbacks.onDone?.({
          ...parseMeta(parsed),
          persisted: Boolean(parsed.persisted),
        });
      } else if (eventName === "error") {
        throw new ApiError(
          typeof parsed.message === "string"
            ? parsed.message
            : "AI streaming failed.",
          500,
          typeof parsed.code === "string" ? parsed.code : "stream_error"
        );
      }
    }
  }
}
