# RedlineBench

**Burn the chat. Negotiate the fine print directly.**

- **Live Demo:** https://openui-hackathon.vercel.app/
- **Event:** Burn The Chat · OpenUI Buildathon (Application Track)

RedlineBench replaces chat-based contract review with a direct-manipulation redline workbench. Click any clause in a freelance agreement, apartment lease, SaaS MSA—or paste your own contract—and **OpenUI** streams clause-specific negotiation controls (`RedlineSlider`, `PositionSelector`, `SafeguardToggle`, `BulkRedlinePlan`, `CounterOfferCard`) that rewrite word-level legal diffs and recalculate the contract's Fairness Score in real time.

## How OpenUI Powers RedlineBench

- **Custom Domain Library (`src/lib/redline-components.tsx` & `src/lib/library.ts`):** Built with `defineComponent` and `createLibrary` from `@openuidev/react-lang`.
- **Compiled Spec & Streaming Autofix (`src/generated/spec.json`):** Generated via `npm run generate` (`openui generate`) and passed to `generateSystemPrompt({ cloud: true, library, promptOptions })` on `/api/redline` so OpenUI Gateway validates and streams OpenUI Lang directly into `<Renderer />`.
- **Live Direct Manipulation (`src/store/use-contract-store.ts`):** Every slider stop, position card, safeguard toggle, and bulk patch mutates live contract state at 60fps, rendering inline word-level strikethrough/insertion diffs (`src/lib/diff.ts`).
- **Live OpenUI Lang Inspector:** Click **`<> Lang`** in the Clause Bench header to inspect the raw OpenUI Lang program as it streams.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Generate your free OpenUI Gateway API key (writes `THESYS_API_KEY` to `.env`):
   ```bash
   npm run generate:apiKey
   ```
3. Run the development server (automatically compiles `src/generated/spec.json`):
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).

## Deploy

```bash
npm run deploy -- --prod
```
