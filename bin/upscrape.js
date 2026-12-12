#!/usr/bin/env node
import { UpscrapeClient } from "../src/index.js";

const [, , cmd, capability, rawInput, ...rest] = process.argv;

if (!cmd || cmd === "-h" || cmd === "--help" || cmd !== "execute" || !capability) {
  console.log(`Upscrape CLI (https://upscrape.com)

Usage:
  UPSCRAPE_API_KEY=... upscrape execute <capability> '<json-input>' [--max-credits N]

Examples:
  upscrape execute googlemaps.search '{"query":"coffee shops","location":"San Francisco, CA","limit":5}'
  upscrape execute tesco.products.search '{"query":"organic milk"}' --max-credits 5

Docs: https://upscrape.com/docs`);
  process.exit(cmd === "-h" || cmd === "--help" ? 0 : 1);
}

let input = {};
if (rawInput && !rawInput.startsWith("--")) {
  input = JSON.parse(rawInput);
}

let maxCredits;
const allFlags = [rawInput, ...rest].filter(Boolean);
const mcIdx = allFlags.indexOf("--max-credits");
if (mcIdx !== -1 && allFlags[mcIdx + 1]) {
  maxCredits = Number(allFlags[mcIdx + 1]);
}

const client = new UpscrapeClient(process.env.UPSCRAPE_API_KEY);
client
  .executeAndWait({ capability, input, maxCredits })
  .then((job) => {
    console.log(JSON.stringify(job, null, 2));
  })
  .catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
