const apiBaseUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1").replace(/\/+$/, "");

export type ApiTemplateRecord = {
  id: string;
  name: string;
  config: Record<string, unknown>;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type ApiTemplateLibrary = {
  active_id: string;
  items: ApiTemplateRecord[];
};

export type ApiProductionJob = {
  id: string;
  template_id: string | null;
  job_type: "manual" | "daily";
  status: "blocked" | "queued" | "running" | "succeeded" | "failed";
  blockers: string[];
  stage: string;
  progress: number;
  attempts: number;
  artifact_name: string | null;
  quality_checks: Record<string, boolean>;
  detail: string;
  created_at: string;
  updated_at: string;
};

export type ApiReelSample = {
  topic: string;
  script: string;
  word_count: number;
  script_source: string;
};

export class ReelForgeApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ReelForgeApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ReelForgeApiError(`Cannot reach ReelForge backend at ${apiBaseUrl}. Start the FastAPI service and retry.`, 0);
  }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const detail = body && typeof body === "object" && "detail" in body
      ? (body as { detail: unknown }).detail
      : `Request failed (${response.status}).`;
    const message = typeof detail === "string" ? detail : JSON.stringify(detail);
    throw new ReelForgeApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function templateBody<T extends { id: string; name: string }>(template: T) {
  const { name, ...fields } = template;
  const config = Object.fromEntries(Object.entries(fields).filter(([key]) => key !== "id"));
  return { name, config };
}

export function getTemplates() {
  return request<ApiTemplateLibrary>("/templates");
}

export function saveTemplate<T extends { id: string; name: string }>(id: string, template: T) {
  return request<ApiTemplateRecord>(`/templates/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(templateBody(template)),
  });
}

export function createTemplate<T extends { id: string; name: string }>(template: T) {
  return request<ApiTemplateRecord>("/templates", {
    method: "POST",
    body: JSON.stringify(templateBody(template)),
  });
}

export function activateTemplate(id: string) {
  return request<ApiTemplateRecord>(`/templates/${encodeURIComponent(id)}/activate`, { method: "POST" });
}

export function restoreDefaultTemplate() {
  return request<ApiTemplateRecord>("/templates/restore-defaults", { method: "POST" });
}

export function getReelSample() {
  return request<ApiReelSample>("/samples/reel");
}

export function createProductionJob(input: {
  topic: string;
  script: string;
  style?: Record<string, unknown>;
}) {
  return request<ApiProductionJob>("/jobs", {
    method: "POST",
    body: JSON.stringify({ job_type: "manual", ...input }),
  });
}

export function getProductionJob(id: string) {
  return request<ApiProductionJob>(`/jobs/${encodeURIComponent(id)}`);
}

export function getProductionJobDownloadUrl(id: string) {
  return `${apiBaseUrl}/jobs/${encodeURIComponent(id)}/download`;
}
