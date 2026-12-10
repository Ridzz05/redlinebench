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
        "PaymentTermsBuilder",
        "RestrictionMatrix",
        "SafeguardToggle",
        "ClauseActionBar",
      ],
      notes: [
        "Every control MUST pass the exact `clauseId` given in the user request so clicking or dragging immediately mutates the live contract on screen.",
        "Pick the single most domain-specific primary control for the clause: PaymentTermsBuilder (payment/invoicing/deposit/late fee), RestrictionMatrix (non-compete/exclusivity/non-solicit/duration+scope), RedlineSlider (single numeric cap/notice/hike limit), or PositionSelector (structural legal stances like IP or AI training).",
        "In RedlineSlider and PositionSelector, stop 0 / first option MUST be the original unmodified clause text with riskDelta 0, followed by 2-3 progressively fairer complete rewritten clause drafts with positive riskDelta values (e.g. 25, 45, 65).",
        "In PaymentTermsBuilder and RestrictionMatrix, index 0 of each lever represents the original clause baseline with riskDelta 0, and `draftTemplate` MUST contain the exact placeholder tokens (`{netDays}`, `{deposit}`, `{lateFee}` or `{duration}`, `{scopeText}`) so combining any lever produces a natural complete paragraph.",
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
    "When inspecting a SINGLE clause: include ClauseDiagnosis, EXACTLY ONE primary rewrite control tailored to that clause's domain—PaymentTermsBuilder (for invoicing, Net days, deposits, late fees), RestrictionMatrix (for non-compete, exclusivity, non-solicit, duration + scope), RedlineSlider (for single numeric caps/limits/notice days), OR PositionSelector (for structural legal stances like IP ownership or AI data training)—NEVER two primary controls on the same clause, plus 1-2 SafeguardToggle switches and ClauseActionBar at the end.",
    "For PaymentTermsBuilder: pass exact `originalText`, a clean `draftTemplate` using `{netDays}`, `{deposit}`, and `{lateFee}`, 3-4 `netOptions`, 3-4 `depositOptions`, and 3 `lateFeeOptions` where index 0 matches the original baseline (`riskDelta: 0`).",
    "For RestrictionMatrix: pass exact `originalText`, a clean `draftTemplate` using `{duration}` and `{scopeText}`, 3-4 `durationStops`, and 3-4 `scopeOptions` where index 0 matches the original baseline (`riskDelta: 0`).",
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
    `root = BenchView([diag, pay, toggle1, actions], "3.2 · Invoicing & Payment Terms", "Tune payment window, upfront deposit, and late interest to rewrite Clause 3.2 live.")
diag = ClauseDiagnosis("payment-terms", "high", "Net-90 pay-when-paid with subjective holdbacks", "You carry 3 months of financing risk and only get paid if the client collects from its customer.", "Pay-when-paid contingency, 90-day delay, and subjective withholding with zero interest.", "Net-30 independent of third parties, 25–30% upfront deposit, and 1.5%/mo late interest.")
pay = PaymentTermsBuilder("payment-terms", "Payment Schedule & Protection", "Client shall pay undisputed invoices within ninety (90) days after Client receives final payment from its end customer (pay-when-paid). Client may withhold payment indefinitely if Client determines in its sole subjective discretion that any deliverable requires revision, with no late payment interest.", "Client shall pay {deposit} and settle undisputed invoices within {netDays} days of receipt, independent of payment from any third party. Disputed items must be identified in writing within ten (10) business days, and overdue undisputed amounts {lateFee}.", [
  { label: "Net-90", days: 90, riskDelta: 0 },
  { label: "Net-45", days: 45, riskDelta: 22 },
  { label: "Net-30", days: 30, riskDelta: 42 },
  { label: "Net-15", days: 15, riskDelta: 52 }
], [
  { label: "0%", pct: 0, clausePhrase: "no upfront deposit", riskDelta: 0 },
  { label: "25%", pct: 25, clausePhrase: "a 25% upfront deposit upon signing", riskDelta: 14 },
  { label: "30%", pct: 30, clausePhrase: "a 30% upfront deposit upon signing", riskDelta: 18 },
  { label: "50%", pct: 50, clausePhrase: "a 50% upfront deposit upon signing", riskDelta: 22 }
], [
  { label: "0%", clausePhrase: "accrue no late payment interest", riskDelta: 0 },
  { label: "1.0%/mo", clausePhrase: "accrue interest at 1.0% per month", riskDelta: 10 },
  { label: "1.5%/mo", clausePhrase: "accrue interest at 1.5% per month", riskDelta: 14 }
])
toggle1 = SafeguardToggle("payment-terms", "Allow work pause on overdue invoices", "Right to pause work if undisputed invoices stay unpaid past 15 days overdue.", "Contractor may suspend Services upon five (5) business days' written notice if any undisputed invoice remains unpaid more than fifteen (15) days past due.", 10, "Added pause right for overdue invoices")
actions = ClauseActionBar("payment-terms", "Lock In Redline", "Next Risky Clause")`,
    `root = BenchView([diag, matrix, actions], "4.1 · Non-Competition & Exclusivity", "Narrow restriction duration and industry scope to protect your future clients.")
diag = ClauseDiagnosis("non-compete", "high", "24-month worldwide software industry ban", "Blocks you from working with almost any tech, AI, fintech, or SaaS company for two full years.", "Global ban spanning entire software sectors for 24 months post-engagement.", "Replace broad non-compete with a 6-month non-solicitation limited to direct Client accounts.")
matrix = RestrictionMatrix("non-compete", "Duration & Scope Matrix", "During the term of this Agreement and for twenty-four (24) months thereafter, Contractor shall not directly or indirectly provide software engineering, consulting, or product services to any business worldwide that operates in technology, artificial intelligence, financial software, or enterprise SaaS.", "During the term of this Agreement and {duration}, Contractor shall not {scopeText}.", [
  { label: "24 mo", months: 24, clausePhrase: "for twenty-four (24) months thereafter", riskDelta: 0 },
  { label: "12 mo", months: 12, clausePhrase: "for twelve (12) months thereafter", riskDelta: 18 },
  { label: "6 mo", months: 6, clausePhrase: "for six (6) months thereafter", riskDelta: 34 },
  { label: "None", months: 0, clausePhrase: "with no post-termination restriction period", riskDelta: 46 }
], [
  { id: "global", label: "Global Tech", summary: "Bans all software, AI, and SaaS work worldwide.", clausePhrase: "provide software services to any business worldwide in tech, AI, fintech, or SaaS", riskDelta: 0 },
  { id: "competitors", label: "Direct Rivals", summary: "Limited only to named head-to-head competitors.", clausePhrase: "provide identical competing deliverables to direct head-to-head competitors named in Exhibit A", riskDelta: 22 },
  { id: "non-solicit", label: "Non-Solicit Only", summary: "Standard bar on poaching Client employees or accounts.", clausePhrase: "knowingly solicit Client's active customers or employees directly introduced during the Services", riskDelta: 38 },
  { id: "confidentiality", label: "NDA Only", summary: "Rely purely on confidentiality with zero client restrictions.", clausePhrase: "use or disclose Client's Confidential Information for any third party, with no restriction on serving other clients", riskDelta: 44 }
])
actions = ClauseActionBar("non-compete", "Lock In Redline", "Next Risky Clause")`,
    `root = BenchView([email, note], "Counter-Offer Email", "Ready to send based on your staged redlines.")
email = CounterOfferCard("Quick redlines on the Contractor Agreement", "Collaborative & Clear", "Hi team,", "Excited to get started on the project. I reviewed the agreement and flagged a few standard updates so we can sign quickly:", [
  "Section 1.1 (IP): Narrowed assignment to paid project deliverables while keeping my pre-existing code libraries.",
  "Section 2.4 (Liability): Added a standard mutual liability cap tied to 1x fees paid."
], "I have attached the redlined text. Happy to jump on a 5-minute call if helpful—otherwise let me know if these look good to finalize.")
note = CalloutNote("Tone check", "Framing edits as standard mutual protections keeps momentum high and avoids triggering a lengthy legal cycle.", "success")`,
  ],
};
