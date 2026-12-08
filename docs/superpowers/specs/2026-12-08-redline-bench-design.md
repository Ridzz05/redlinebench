# RedlineBench — Application Design Spec

**Target Track:** Burn The Chat · OpenUI Buildathon — Application Track (*Slow Burn*)  
**Date:** 2026-12-08  
**Approach Selected:** Approach 1 — Split Live Document Canvas + Streaming OpenUI Inspector

## 1. Intent & Why
People sign freelance contracts, apartment leases, and SaaS terms containing asymmetric traps (unlimited liability, broad IP grabs, Net-90 payment, silent auto-renewal) because reading legal prose is exhausting and chatting with an AI about a contract still leaves you manually copying text back and forth.

**RedlineBench** burns the chat interface completely. Instead of a chat thread, the user works directly on a live contract sheet on the left while OpenUI streams bespoke, clause-specific negotiation controls (sliders, position selectors, safeguard toggles, multi-clause triage cards, counter-offer email composer) on the right. Every tap or drag mutates the live redline diff and Fairness Score at 60fps.

## 2. Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Zero-friction first impression: judges land directly on a live, pre-analyzed realistic contract and can click a red clause and drag a slider within 5 seconds (no login, no empty blank chat).
  - Real OpenUI work: custom domain component library (`defineComponent` + `createLibrary`) compiled via `openui generate` and streamed through OpenUI Gateway (`google/gemini-3.6-flash-free` default + model switcher) into `<Renderer />`.
  - Direct manipulation loop: OpenUI-rendered controls mutate Zustand contract state immediately, rendering word-level strikethrough/insertion diffs and updating Fairness Score in real time.
  - Full workflow completion: load any of 3 realistic presets OR paste/upload a custom contract → inspect/redline clauses via OpenUI → export clean redlined text, markdown diff, or tailored counter-offer email.
- **Non-Goals:**
  - Not legal advice (subtle honest disclaimer in footer).
  - No user auth, database persistence, or billing flows.
  - No chat bubble thread or `AgentInterface` shell.
- **Anti-Goals (would cause failure):**
  - Looking like a chatbot with cards dropped into messages.
  - Generic dark-mode neon/purple AI aesthetic or fake vanity stat cards.
  - Controls that don't actually modify the contract text on screen.

## 3. Architecture & Approaches Considered
1. **Split Live Document Canvas + Streaming OpenUI Inspector *(Chosen)*** — Dedicated 2-pane workbench (`60%` live paper contract sheet + `40%` OpenUI `<Renderer />` Clause Bench) connected via Zustand store. Maximum *Interface Fit* and *UX Polish*.
2. **Document Canvas + `AgentInterface` Sidebar** — Rejected because a chat sidebar still reads as a chat wrapper.
3. **Full-Viewport Morphing OpenUI** — Rejected because re-streaming the whole screen on each click breaks 60fps direct manipulation of the document itself.

## 4. Visual System
- **Editorial Paper & Ink (Light-first with optional Dark Desk toggle):**
  - Paper Desk: `#F7F5F0`, Contract Sheet: `#FFFFFF` (`1px solid #E5E0D5`), Inspector Bench: `#F2EFE9`.
  - Primary Ink: `#161614`, Secondary: `#57534E`, Muted: `#8C857B`.
  - Redline Deletion / High Risk: `#B91C1C` on `#FEF2F2`.
  - Redline Addition / Resolved: `#15803D` on `#F0FDF4`.
  - Caution / Medium Risk: `#B45309` on `#FFFBEB`.
  - Primary Stamp Accent: `#C2410C`.
- **Typography:** `Source Serif 4` (contract prose), `Inter` (UI chrome), `JetBrains Mono` (clause numbers, risk scores, tabular figures).

## 5. Custom OpenUI Component Library (`src/lib/redline-library.ts`)
- `BenchView` (root): container with optional heading, subtitle, and children.
- `ClauseDiagnosis`: severity badge, plain-English translation, hidden trap callout, market standard benchmark.
- `RedlineSlider`: stepped negotiation lever (`stops[]` with `label`, `valueLabel`, `riskDelta`, `rewrittenText`, `summary`) — dragging immediately updates live clause redline in Zustand.
- `PositionSelector`: clickable legal position cards (`options[]` with `id`, `title`, `badge`, `riskDelta`, `rewrittenText`, `rationale`) — clicking immediately updates live clause redline.
- `SafeguardToggle`: boolean switch that toggles a protective sentence or replacement directly into the active clause.
- `BulkRedlinePlan`: multi-clause triage list for global goals (e.g. "Protect my IP and limit liability") with per-clause Apply and one-click Apply All.
- `CounterOfferCard`: live negotiation email preview generated from actual staged redlines with Copy and Mailto actions.
- `ClauseActionBar`: Lock In / Revert to Original / Next Risky Clause workflow buttons.
- `CalloutNote`: concise warning or negotiation tip.

## 6. Streaming Data Flow
1. User clicks a clause, enters a negotiation goal in the top Command Bar, clicks **Draft Counter-Offer**, or pastes a custom contract.
2. Frontend POSTs structured context (active clause or full contract summary + current redlines + user intent + selected model) to `/api/redline`.
3. `/api/redline` calls OpenUI Gateway (`https://api.thesys.dev/v1/chat/completions`, `stream: true`) with `generateSystemPrompt({ cloud: true, library, promptOptions })` from compiled `src/generated/redline-spec.json`.
4. Response streams raw OpenUI Lang deltas via SSE/text stream directly into `<Renderer library={redlineLibrary} response={content} isStreaming={isStreaming} />`.
5. User interacts with rendered controls → Zustand updates `clauses[id].proposedText`, `clauses[id].status`, and recomputes `fairnessScore` synchronously at 60fps → left contract sheet displays live word-level diff.
6. Custom pasted contracts call `/api/scan` (structured JSON via OpenUI Gateway) to classify clause titles, risk levels, and one-line traps before entering the workbench.
