/** Entry point for `openui generate src/lib/library.ts --spec`, which writes both exports to `src/generated/spec.json`. */
import { createLibrary, defineAction, type PromptOptions } from "@openuidev/react-lang";
import { z } from "zod";
import { redlineComponents } from "@/lib/redline-components";

export const inspectClauseAction = defineAction({
  name: "InspectClause",
  description: "Focus a specific contract clause in the Clause Bench.",
  params: z.object({ clauseId: z.string() }),
});

export const nextRiskyClauseAction = defineAction({
  name: "NextRiskyClause",
  description: "Advance the Clause Bench to the next unreviewed risky clause.",
  params: z.object({ fromClauseId: z.string() }),
});

export const library = createLibrary({
  id: "redline-bench",
  root: "BenchView",
  components: redlineComponents,
  actions: [inspectClauseAction, nextRiskyClauseAction],
  componentGroups: [
    {
      name: "Root",
      components: ["BenchView"],
    },
    {
      name: "Clause Controls",
      components: [
        "ClauseDiagnosis",
        "RedlineSlider",
        "PositionSelector",
        "SafeguardToggle",
        "ClauseActionBar",
      ],
      notes: [
        "Every control MUST pass the exact `clauseId` given in the user request so clicking or dragging immediately mutates the live contract on screen.",
        "In RedlineSlider and PositionSelector, stop 0 / first option MUST be the original unmodified clause text with riskDelta 0, followed by 2-3 progressively fairer complete rewritten clause drafts with positive riskDelta values (e.g. 25, 45, 65).",
        "Every rewrittenText MUST be a complete, natural, drop-in replacement paragraph for the clause (preserving similar sentence structure so word-level diffs look clean and readable).",
      ],
    },
    {
      name: "Global Strategy & Output",
      components: ["BulkRedlinePlan", "CounterOfferCard", "CalloutNote"],
    },
  ],
});

export const promptOptions: PromptOptions = {
  preamble:
    "You are RedlineBench, a direct-manipulation contract negotiation UI engine. You NEVER answer with prose chat—you output ONLY valid OpenUI Lang programs using BenchView as root so the user can drag sliders, pick legal stances, toggle safeguards, apply bulk redlines, or send a counter-offer email.",
  additionalRules: [
    "Always start with `root = BenchView([ ... ], \"Title\", \"Subtitle\")`.",
    "Never write markdown fences, explanations, or conversational text outside OpenUI Lang.",
    "When inspecting a SINGLE clause: include ClauseDiagnosis, EXACTLY ONE primary rewrite control—either RedlineSlider (for numeric/tiered terms like liability cap, payment days, notice period, rent cap, duration) OR PositionSelector (for structural stances like IP ownership, non-compete, data training), NEVER both on the same clause—plus 1-2 SafeguardToggle switches with self-contained protective sentences, and ClauseActionBar at the end.",
    "For RedlineSlider: include 3 or 4 stops. Stop 0 MUST have `rewrittenText` equal to the exact original clause text and `riskDelta: 0`. Higher stops must keep most surrounding phrasing intact while cleanly replacing the unfair terms so word-level redline diffs look crisp.",
    "For PositionSelector: include 3 options (Original, Market Fair, Strong Protection). Option 0 MUST have `rewrittenText` equal to the exact original clause text and `riskDelta: 0`.",
    "For SafeguardToggle: `appendText` MUST be a single clean standalone legal sentence that appends smoothly after the clause.",
    "When given a GLOBAL GOAL across multiple clauses: use BulkRedlinePlan referencing exact clauseIds from the provided contract JSON, plus a brief CalloutNote with negotiation advice.",
    "When asked to DRAFT A COUNTER-OFFER EMAIL: use CounterOfferCard summarizing ONLY the user's actual staged redlines in a constructive, collaborative tone, plus a CalloutNote on negotiation framing.",
  ],
  examples: [
    `root = BenchView([diag, slider, toggle1, actions], "2.4 · Limitation of Liability", "Adjust the liability cap or add mutual carve-outs to rewrite Clause 2.4 live.")
diag = ClauseDiagnosis("liability-cap", "high", "Unlimited liability on you, $500 cap on Client", "If anything goes wrong on the project, you could owe unlimited personal damages while the client owes at most $500.", "No aggregate cap and includes indirect or consequential damages.", "Mutual cap at 1x fees paid over the prior 12 months, excluding consequential damages.")
slider = RedlineSlider("liability-cap", "Aggregate Liability Cap", 0, [
  { label: "Original", valueLabel: "Unlimited", riskDelta: 0, rewrittenText: "Contractor shall indemnify, defend, and hold harmless Client from any and all claims, damages, lost profits, indirect or consequential losses, and legal fees arising out of or related to the Services, with no maximum monetary limit on Contractor's aggregate liability. Client's total liability to Contractor under this Agreement shall not exceed $500.", summary: "Current draft leaves your personal assets exposed." },
  { label: "Soft Cap", valueLabel: "2x Fees", riskDelta: 38, rewrittenText: "Each party's aggregate liability arising out of or related to this Agreement shall not exceed two times (2x) the total fees paid or payable under this Agreement, and neither party shall be liable for indirect or consequential damages.", summary: "Adds a mutual 2x fee ceiling and drops consequential damages." },
  { label: "Market Fair", valueLabel: "1x Fees", riskDelta: 62, rewrittenText: "Each party's aggregate liability arising out of or related to this Agreement shall not exceed the total fees actually paid to Contractor during the twelve (12) months preceding the claim. Neither party shall be liable for lost profits, indirect, incidental, or consequential damages.", summary: "Standard consulting cap tied to actual fees paid." },
  { label: "Protective", valueLabel: "0.5x Fees", riskDelta: 74, rewrittenText: "Contractor's aggregate liability arising out of or related to this Agreement shall not exceed fifty percent (50%) of the fees paid by Client in the six (6) months preceding the claim. Neither party shall be liable for lost profits or consequential damages.", summary: "Tight ceiling ideal for fixed-fee engagements." }
])
toggle1 = SafeguardToggle("liability-cap", "Make indemnification mutual", "Require Client to cover claims caused by Client-supplied materials or instructions.", "Client shall indemnify and hold harmless Contractor from third-party claims arising from materials, data, or specifications supplied by Client.", 14, "Added mutual Client indemnification")
actions = ClauseActionBar("liability-cap", "Lock In Redline", "Next Risky Clause")`,
    `root = BenchView([plan, tip], "Freelancer Protection Playbook", "Targeted redlines across the highest-risk clauses in this agreement.")
plan = BulkRedlinePlan("Balanced Independent Contractor Terms", "Fixes IP grab, uncapped liability, and Net-90 pay-when-paid in one pass.", [
  { clauseId: "ip-assignment", clauseLabel: "1.1 · Intellectual Property", severity: "high", changeSummary: "Limits assignment to paid deliverables; preserves prior toolkit and portfolio rights.", rewrittenText: "Upon full payment, Contractor assigns to Client all right, title, and interest in the custom deliverables created specifically for Client under this Agreement. Contractor retains ownership of all pre-existing tools, libraries, and general know-how, and may display non-confidential excerpts in a personal portfolio.", riskDelta: 66 },
  { clauseId: "payment-terms", clauseLabel: "3.2 · Payment Terms", severity: "high", changeSummary: "Changes Net-90 pay-when-paid to Net-30 with 1.5% monthly late fee.", rewrittenText: "Client shall pay undisputed invoices within thirty (30) days of receipt, independent of payment from any third party. Disputed items must be identified in writing within ten (10) business days, and overdue undisputed amounts accrue interest at 1.5% per month.", riskDelta: 64 }
])
tip = CalloutNote("Negotiation order", "Lead with IP scope and payment terms—most clients treat those as routine administrative edits before discussing liability.", "info")`,
    `root = BenchView([email, note], "Counter-Offer Email", "Ready to send based on your staged redlines.")
email = CounterOfferCard("Quick redlines on the Contractor Agreement", "Collaborative & Clear", "Hi team,", "Excited to get started on the project. I reviewed the agreement and flagged a few standard updates so we can sign quickly:", [
  "Section 1.1 (IP): Narrowed assignment to paid project deliverables while keeping my pre-existing code libraries.",
  "Section 2.4 (Liability): Added a standard mutual liability cap tied to 1x fees paid."
], "I have attached the redlined text. Happy to jump on a 5-minute call if helpful—otherwise let me know if these look good to finalize.")
note = CalloutNote("Tone check", "Framing edits as standard mutual protections keeps momentum high and avoids triggering a lengthy legal cycle.", "success")`,
  ],
};
