export const DEFAULT_BASE_URL = "https://data.upscrape.com";
export const DEFAULT_WAIT_SECONDS = 30;
export const VERSION = "0.1.0";

export class UpscrapeError extends Error {
  constructor({ statusCode = 0, code = "api_error", message = "Upscrape API error", fields = undefined, jobId = undefined } = {}) {
    super(message || `${code} (HTTP ${statusCode})`);
    this.name = "UpscrapeError";
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
    this.jobId = jobId;
  }
}

export class UpscrapeClient {
  /**
   * @param {string | { apiKey: string, baseUrl?: string, fetch?: typeof fetch, userAgent?: string }} options
   */
  constructor(options) {
    const cfg = typeof options === "string" ? { apiKey: options } : (options || {});
    this.apiKey = (cfg.apiKey || process.env.UPSCRAPE_API_KEY || "").trim();
    this.baseUrl = (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = cfg.fetch || globalThis.fetch;
    this.userAgent = cfg.userAgent || `upscrape-js/${VERSION}`;
  }

  /**
   * Execute any Upscrape capability via POST /execute.
   */
  async execute({ capability, input = {}, maxCredits, waitSeconds = DEFAULT_WAIT_SECONDS, idempotencyKey, signal } = {}) {
    if (!capability || !String(capability).trim()) {
      throw new Error("upscrape: capability is required");
    }
    const headers = this.#headers({ "Content-Type": "application/json" });
    if (typeof waitSeconds === "number" && waitSeconds > 0) {
      headers["Prefer"] = `wait=${Math.min(30, Math.floor(waitSeconds))}`;
    }
    if (idempotencyKey) {
      headers["Idempotency-Key"] = String(idempotencyKey);
    }

    const body = { capability: String(capability), input };
    if (typeof maxCredits === "number") {
      body.max_credits = maxCredits;
    }

    const res = await this.fetchImpl(`${this.baseUrl}/execute`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });
    return this.#parseJobResponse(res);
  }

  /**
   * Fetch the status and result of an existing job via GET /jobs/:jobId.
   */
  async getJob(jobId, { signal } = {}) {
    if (!jobId || !String(jobId).trim()) {
      throw new Error("upscrape: jobId is required");
    }
    const res = await this.fetchImpl(`${this.baseUrl}/jobs/${encodeURIComponent(String(jobId))}`, {
      method: "GET",
      headers: this.#headers(),
      signal,
    });
    return this.#parseJobResponse(res);
  }

  /**
   * Execute a capability and automatically poll GET /jobs/:id until completed or failed.
   */
  async executeAndWait(request, { timeoutMs = 120_000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    let job = await this.execute(request);
    let backoffMs = 2000;

    while (job && (job.state === "queued" || job.state === "running" || job.state === "retrying")) {
      if (Date.now() >= deadline) {
        throw new UpscrapeError({
          statusCode: 408,
          code: "poll_timeout",
          message: `Timed out waiting for job ${job.job_id}`,
          jobId: job.job_id,
        });
      }
      const waitMs = Math.min(job.poll_after_ms || backoffMs, Math.max(50, deadline - Date.now()));
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      job = await this.getJob(job.job_id, { signal: request?.signal });
      backoffMs = Math.min(10_000, backoffMs * 2);
    }

    if (!job || job.state === "failed" || job.success === false) {
      throw new UpscrapeError({
        statusCode: job?.statusCode || 500,
        code: job?.error?.code || "job_failed",
        message: job?.error?.message || "Upscrape job failed",
        fields: job?.error?.fields,
        jobId: job?.job_id,
      });
    }

    return job;
  }

  #headers(extra = {}) {
    const headers = {
      Accept: "application/json",
      "User-Agent": this.userAgent,
      ...extra,
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  async #parseJobResponse(res) {
    const text = await res.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: { code: "invalid_json", message: text } };
      }
    }
    data.statusCode = res.status;
    data.data = Array.isArray(data.results) && data.results.length > 0 ? data.results[0].data : undefined;

    if (!res.ok || data.state === "failed") {
      throw new UpscrapeError({
        statusCode: res.status,
        code: data?.error?.code || `http_${res.status}`,
        message: data?.error?.message || text || `HTTP ${res.status}`,
        fields: data?.error?.fields,
        jobId: data?.job_id,
      });
    }
    return data;
  }
}

export default UpscrapeClient;
