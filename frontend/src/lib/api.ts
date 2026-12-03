export type AgentMode = "chat" | "surf" | "automate";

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

export async function sendEchoMessage(
  message: string,
  mode: AgentMode
): Promise<EchoChatResponse> {
  return request<EchoChatResponse>("/api/v1/chat/echo", {
    method: "POST",
    body: JSON.stringify({ message, mode }),
  });
}
