export const DEFAULT_BASE_URL: string;
export const DEFAULT_WAIT_SECONDS: number;
export const VERSION: string;

export interface UpscrapeClientOptions {
  apiKey?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  userAgent?: string;
}

export interface ExecuteRequest {
  capability: string;
  input?: Record<string, unknown>;
  maxCredits?: number;
  waitSeconds?: number;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface JobError {
  code: string;
  message: string;
  fields?: Record<string, unknown>;
}

export interface JobResponse<T = unknown> {
  job_id: string;
  state: "queued" | "running" | "retrying" | "completed" | "failed" | string;
  success: boolean;
  platform?: string;
  capability?: string;
  results?: Array<{ data: T }>;
  data?: T;
  billing?: { credits_charged: number };
  error?: JobError;
  poll_url?: string;
  poll_after_ms?: number;
  started_at?: string;
  completed_at?: string;
  statusCode: number;
}

export class UpscrapeError extends Error {
  statusCode: number;
  code: string;
  fields?: Record<string, unknown>;
  jobId?: string;
  constructor(opts?: {
    statusCode?: number;
    code?: string;
    message?: string;
    fields?: Record<string, unknown>;
    jobId?: string;
  });
}

export class UpscrapeClient {
  constructor(options?: string | UpscrapeClientOptions);
  execute<T = unknown>(request: ExecuteRequest): Promise<JobResponse<T>>;
  getJob<T = unknown>(jobId: string, options?: { signal?: AbortSignal }): Promise<JobResponse<T>>;
  executeAndWait<T = unknown>(
    request: ExecuteRequest,
    options?: { timeoutMs?: number }
  ): Promise<JobResponse<T>>;
}

export default UpscrapeClient;
