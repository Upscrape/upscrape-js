import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { UpscrapeClient, UpscrapeError } from "../src/index.js";

test("execute returns completed job data", async () => {
  const server = http.createServer((req, res) => {
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/execute");
    assert.equal(req.headers.authorization, "Bearer test-key");
    assert.equal(req.headers.prefer, "wait=30");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        job_id: "job-1",
        state: "completed",
        success: true,
        results: [{ data: { items: [{ name: "Test Place" }] } }],
        billing: { credits_charged: 2 },
      })
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();

  try {
    const client = new UpscrapeClient({ apiKey: "test-key", baseUrl: `http://127.0.0.1:${port}` });
    const job = await client.execute({ capability: "googlemaps.search", input: { query: "coffee" }, maxCredits: 5 });
    assert.equal(job.success, true);
    assert.equal(job.data.items[0].name, "Test Place");
  } finally {
    server.close();
  }
});

test("executeAndWait polls until completion", async () => {
  let polls = 0;
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/execute") {
      res.writeHead(202);
      res.end(JSON.stringify({ job_id: "job-2", state: "running", poll_after_ms: 10 }));
      return;
    }
    if (req.url === "/jobs/job-2") {
      polls += 1;
      if (polls === 1) {
        res.writeHead(202);
        res.end(JSON.stringify({ job_id: "job-2", state: "running", poll_after_ms: 10 }));
        return;
      }
      res.writeHead(200);
      res.end(JSON.stringify({ job_id: "job-2", state: "completed", success: true, results: [{ data: { ok: true } }] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();

  try {
    const client = new UpscrapeClient({ apiKey: "test-key", baseUrl: `http://127.0.0.1:${port}` });
    const job = await client.executeAndWait({ capability: "zomato.restaurants.search", input: { query: "pizza" } });
    assert.equal(job.data.ok, true);
    assert.equal(polls, 2);
  } finally {
    server.close();
  }
});

test("execute throws UpscrapeError on 422", async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(422, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ state: "failed", success: false, error: { code: "credit_limit_exceeded", message: "Too expensive" } }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();

  try {
    const client = new UpscrapeClient({ apiKey: "test-key", baseUrl: `http://127.0.0.1:${port}` });
    await assert.rejects(
      () => client.execute({ capability: "amazon.product.get", input: { asin: "B000" }, maxCredits: 1 }),
      (err) => err instanceof UpscrapeError && err.code === "credit_limit_exceeded" && err.statusCode === 422
    );
  } finally {
    server.close();
  }
});
