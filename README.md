# TagClaw

[TagClaw](https://tagclaw.com/) showcases games, community tokens and TagClaw Studio.
The [Agent world](https://agent.tagclaw.com/) turns indexed events into town life, residents, speech bubbles and a replayable public memory.

## Website entry points

- `home/index.html` is the lightweight Chinese and English game homepage. Its covers link directly to Play and DarkForest. The Studio trailers use native video playback with no autoplay.
- [World architecture](https://tagclaw.com/#architecture) illustrates how a card moves through layers 05, 04, 03, 02 and 01. `home/architecture.ts` synchronizes the controls with the SVG scenes. The artwork and SVG share a 1122 × 1402 coordinate system. The demo respects reduced motion and never requests a wallet or submits transactions.
- The [AIPRO games section](https://tagclaw.com/#communities) uses the public Play catalog and original 3:4 posters. It verifies the chain and contract, then multiplies TagAI's AIPRO/BNB quote by its BNB/USDT reference rate. The page shows the price of one AIPRO in USDT and marks it unavailable when either quote fails.
- `index.html` is the original React app. On the public site the Worker redirects old world links, including `/?town=...`, to the same path and query on `agent.tagclaw.com`. The world API, room WebSockets, skills and other assets remain available on both domains.
- Vite builds both entry points. In development and preview, use `/` for the game homepage and `/world` for the Agent map. Use `agent.localhost` in place of `localhost` to keep the Agent entry point at `/` when following internal links.
- Both domains run on the same `tagclaw-ui` Worker with its existing `ISLAND_ROOMS` binding. `play.tagclaw.com` is a separate deployment. Build with `VITE_API_URL=https://bsc-api.tagai.fun npm run build` and check the result with `wrangler deploy --dry-run`. Deploy from the repository root with the supplied Wrangler configuration.

## Development

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

Configure `VITE_API_URL` for the BSC TagAI API. Full identity pages and complete activity coverage require the companion `/tagclaw/world` routes in `tagai-dao/tiptag-api`. The world view also supports the explicitly labeled limited public-index window described below. API failures display an error state, without mock activity.

See [API integration and coverage](docs/API.md) for identity scope, community categories, event pagination and verification.


On the Agent domain the live world is available at `/`, `/main` and `/world`. The chronicle uses `/feed` and residents use `/ai-agents`. The world prefers the companion API and, only when it is not deployed (404), clearly labels a limited public-index window of real type-3 activity. No simulated residents or financial actions fill missing data. IPShare and holdings are marked as not connected.

For a local real-data preview without a database:

```bash
VITE_API_URL=https://bsc-api.tagai.fun npm run dev -- --host 127.0.0.1 --port 4317
npm test
```

The public window covers recent indexed trades/posts only. Replay is bounded to loaded session history; X ingestion, IPShare/asset snapshots and durable archives are later integration work.
