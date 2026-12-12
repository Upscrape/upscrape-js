# Upscrape JavaScript / TypeScript SDK & CLI (`@upscrape/sdk`)

Official zero-dependency Node.js SDK, TypeScript definitions, and CLI for **[Upscrape](https://upscrape.com)** — real-time web scraping APIs and hosted MCP server for **80+ commerce, grocery, social media, travel, and maps platforms**.

- **80+ live platforms over one API:** Swiggy, Zomato, Blinkit, Zepto, Flipkart, Tesco, Ocado, Sainsbury's, Asda, Aldi, Lidl, Talabat, Agoda, Amazon, IKEA, Google Maps, LinkedIn, TikTok, Instagram, YouTube, Reddit, Pinterest, eBay, and more.
- **Zero dependencies:** Uses native `fetch` (Node.js 18+), ships ESM, CommonJS, and TypeScript `.d.ts`.
- **Transparent pay-per-request pricing:** Every endpoint shows its credit price before running; failed calls are free.

## Install

```bash
npm install @upscrape/sdk
```

## Quickstart (SDK)

```js
import { UpscrapeClient } from "@upscrape/sdk";

const client = new UpscrapeClient(process.env.UPSCRAPE_API_KEY);

const job = await client.executeAndWait({
  capability: "googlemaps.search",
  input: {
    query: "coffee shops",
    location: "San Francisco, CA",
    limit: 5,
  },
  maxCredits: 5,
});

console.log(job.data.items);
```

## Quickstart (CLI)

```bash
export UPSCRAPE_API_KEY="your_api_key"
npx @upscrape/sdk execute googlemaps.search '{"query":"coffee shops","location":"San Francisco, CA","limit":5}'
```

## Links

- **Website:** [upscrape.com](https://upscrape.com)
- **API Docs:** [upscrape.com/docs](https://upscrape.com/docs)
- **Hosted MCP Server:** [upscrape.com/mcp-server](https://upscrape.com/mcp-server)
- **Catalog for LLMs (`llms.txt`):** [upscrape.com/llms.txt](https://upscrape.com/llms.txt)

## License

MIT
