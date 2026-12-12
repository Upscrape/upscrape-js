"use strict";

const DEFAULT_BASE_URL = "https://data.upscrape.com";
const DEFAULT_WAIT_SECONDS = 30;
const VERSION = "0.1.0";

class UpscrapeError extends Error {
  constructor({ statusCode = 0, code = "api_error", message = "Upscrape API error", fields = undefined, jobId = undefined } = {}) {
    super(message || `${code} (HTTP ${statusCode})`);
    this.name = "UpscrapeError";
    this.statusCode = statusCode;
    this.code = code;
    this.fields = fields;
    this.jobId = jobId;
  }
}

class UpscrapeClient {
  constructor(options) {
    const cfg = typeof options === "string" ? { apiKey: options } : (options || {});
    this.apiKey = (cfg.apiKey || process.env.UPSCRAPE_API_KEY || "").trim();
    this.baseUrl = (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = cfg.fetch || globalThis.fetch;
    this.userAgent = cfg.userAgent || `upscrape-js/${VERSION}`;
  }

  _headers(extra = {}) {
    const headers = Object.assign({ Accept: "application/json", "User-Agent": this.userAgent }, extra);
    if (this.apiKey) headers["Authorization"] = `Bearer ${this.apiKey}`;
    return headers;
  }

  async _parseJobResponse(res) {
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
        code: (data.error && data.error.code) || `http_${res.status}`,
        message: (data.error && data.error.message) || text || `HTTP ${res.status}`,
        fields: data.error && data.error.fields,
        jobId: data.job_id,
      });
    }
    return data;
  }

  async execute({ capability, input = {}, maxCredits, waitSeconds = DEFAULT_WAIT_SECONDS, idempotencyKey, signal } = {}) {
    if (!capability || !String(capability).trim()) throw new Error("upscrape: capability is required");
    const headers = this._headers({ "Content-Type": "application/json" });
    if (typeof waitSeconds === "number" && waitSeconds > 0) {
      headers["Prefer"] = `wait=${Math.min(30, Math.floor(waitSeconds))}`;
    }
    if (idempotencyKey) headers["Idempotency-Key"] = String(idempotencyKey);
    const body = { capability: String(capability), input };
    if (typeof maxCredits === "number") body.max_credits = maxCredits;
    const res = await this.fetchImpl(`${this.baseUrl}/execute`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });
    return this._parseJobResponse(res);
  }

  async getJob(jobId, { signal } = {}) {
    if (!jobId || !String(jobId).trim()) throw new Error("upscrape: jobId is required");
    const res = await this.fetchImpl(`${this.baseUrl}/jobs/${encodeURIComponent(String(jobId))}`, {
      method: "GET",
      headers: this._headers(),
      signal,
    });
    return this._parseJobResponse(res);
  }

  async executeAndWait(request, { timeoutMs = 120000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    let job = await this.execute(request);
    let backoffMs = 2000;
    while (job && (job.state === "queued" || job.state === "running" || job.state === "retrying")) {
      if (Date.now() >= deadline) {
        throw new UpscrapeError({ statusCode: 408, code: "poll_timeout", message: `Timed out waiting for job ${job.job_id}`, jobId: job.job_id });
      }
      const waitMs = Math.min(job.poll_after_ms || backoffMs, Math.max(50, deadline - Date.now()));
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      job = await this.getJob(job.job_id, { signal: request && request.signal });
      backoffMs = Math.min(10000, backoffMs * 2);
    }
    if (!job || job.state === "failed" || job.success === false) {
      throw new UpscrapeError({
        statusCode: (job && job.statusCode) || 500,
        code: (job && job.error && job.error.code) || "job_failed",
        message: (job && job.error && job.error.message) || "Upscrape job failed",
        fields: job && job.error && job.error.fields,
        jobId: job && job.job_id,
      });
    }
    return job;
  }
}

module.exports = {
  DEFAULT_BASE_URL,
  DEFAULT_WAIT_SECONDS,
  VERSION,
  UpscrapeClient,
  UpscrapeError,
  default: UpscrapeClient,
};
