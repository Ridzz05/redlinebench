import { generateSystemPrompt } from "@openuidev/lang-core";
import librarySpec from "@/generated/spec.json";
import { requiredEnv } from "@/lib/env";
import { resolveRequestedModel } from "@/lib/models";

export const runtime = "nodejs";

const { promptOptions, ...library } = librarySpec;

const SYSTEM_PROMPT = generateSystemPrompt({
  cloud: true,
  library,
  promptOptions,
});

interface ClausePayload {
  id: string;
  number: string;
  title: string;
  originalText: string;
  proposedText: string;
  currentRisk: string;
  currentScore: number;
  trapSummary: string;
  changeSummary?: string;
  status: string;
}

interface ContractMetaPayload {
  title: string;
  category: string;
  parties: string;
  jurisdiction: string;
  counterpartyRole: string;
  yourRole: string;
}

interface RedlineRequestBody {
  mode: "clause" | "goal" | "counter_offer";
  model?: unknown;
  contractMeta: ContractMetaPayload;
  clause?: ClausePayload;
  clauses?: ClausePayload[];
  goal?: string;
  tone?: string;
}

function buildUserPrompt(body: RedlineRequestBody): string {
  const { mode, contractMeta } = body;

  if (mode === "clause" && body.clause) {
    const c = body.clause;
    return [
      `MODE: SINGLE_CLAUSE_BENCH`,
      `Contract: ${contractMeta.title} (${contractMeta.category})`,
      `Your Role: ${contractMeta.yourRole} | Counterparty: ${contractMeta.counterpartyRole} | Jurisdiction: ${contractMeta.jurisdiction}`,
      `Target clauseId: "${c.id}"`,
      `Clause Number & Title: ${c.number} · ${c.title}`,
      `Original Clause Text:\n"""${c.originalText}"""`,
      c.proposedText !== c.originalText
        ? `Current User Draft:\n"""${c.proposedText}"""`
        : "",
      body.goal ? `Additional user request on this clause: ${body.goal}` : "",
      "",
      `Build an interactive OpenUI BenchView for clauseId "${c.id}" tailored specifically for the ${contractMeta.yourRole} negotiating against ${contractMeta.counterpartyRole}.`,
      `- Include ClauseDiagnosis with plain-English impact for ${contractMeta.yourRole}, exact trap/leverage, and market standard.`,
      `- Include EXACTLY ONE primary rewrite control matched to this clause's domain (never combine two primary controls on the same clause):`,
      `  * Use PaymentTermsBuilder when the clause covers invoicing, Net payment days, upfront deposits, milestone payments, or late-payment interest.`,
      `  * Use RestrictionMatrix when the clause covers non-compete, exclusivity, non-solicitation, or post-term duration + scope restrictions.`,
      `  * Use RedlineSlider (3-4 stops) when the clause has a single tunable numeric threshold (liability cap, notice days, rent increase %, dollar ceiling).`,
      `  * Use PositionSelector (3 cards) when the clause involves distinct structural legal stances (IP ownership, AI model training, maintenance duties, publicity).`,
      `  * Add 1 or 2 SafeguardToggle switches below it for independent additive protective sentences.`,
      `- Stop 0 / Option 0 / Lever index 0 MUST represent the exact Original Clause Text above with riskDelta 0.`,
      `- Every rewrittenText (or interpolated draftTemplate) must preserve clean legal phrasing similar to the original so inline redline diffs look crisp and realistic.`,
      `- Finish with ClauseActionBar("${c.id}", "Lock In Redline", "Next Risky Clause").`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (mode === "goal" && Array.isArray(body.clauses)) {
    const summaryList = body.clauses
      .map(
        (c) =>
          `- clauseId: "${c.id}" | ${c.number} ${c.title} | risk: ${c.currentRisk} (${c.currentScore}/100)\n  originalText: "${c.originalText}"`,
      )
      .join("\n");

    return [
      `MODE: GLOBAL_GOAL_STRATEGY`,
      `Contract: ${contractMeta.title} (${contractMeta.category})`,
      `Your Role: ${contractMeta.yourRole} | Counterparty: ${contractMeta.counterpartyRole}`,
      `User Negotiation Goal: "${body.goal || "Fix all high-risk traps and make this agreement balanced"}"`,
      "",
      `Contract Clauses:`,
      summaryList,
      "",
      `Build a BenchView containing a BulkRedlinePlan addressing the relevant clauses for the user's goal, plus a CalloutNote with practical negotiation framing.`,
      `CRITICAL: Every patch's clauseId MUST exactly match one of the clauseId values listed above, and rewrittenText MUST be a complete drop-in replacement paragraph for that clause.`,
    ].join("\n");
  }

  if (mode === "counter_offer" && Array.isArray(body.clauses)) {
    const modified = body.clauses.filter(
      (c) => c.proposedText.trim() !== c.originalText.trim() || c.status === "redlined",
    );
    const targetList =
      modified.length > 0
        ? modified
        : body.clauses.filter((c) => c.currentRisk === "high").slice(0, 4);

    const diffSummary = targetList
      .map(
        (c) =>
          `- Section ${c.number} (${c.title}):\n  Summary: ${c.changeSummary || c.trapSummary}\n  Original: "${c.originalText}"\n  Proposed: "${c.proposedText}"`,
      )
      .join("\n");

    return [
      `MODE: COUNTER_OFFER_EMAIL`,
      `Contract: ${contractMeta.title}`,
      `Sender Role: ${contractMeta.yourRole} | Recipient: ${contractMeta.counterpartyRole}`,
      `Desired Tone: ${body.tone || "Collaborative, crisp, and professional"}`,
      modified.length > 0
        ? `User's Staged Redlines (${modified.length} clauses changed):`
        : `No redlines staged yet—draft a polite initial pushback covering the highest-risk clauses below:`,
      diffSummary,
      "",
      `Build a BenchView with CounterOfferCard and a concise CalloutNote advising on how to send these redlines smoothly.`,
    ].join("\n");
  }

  return "Build a BenchView with a CalloutNote asking the user to select a clause.";
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 64_000) {
    return Response.json(
      { error: { message: "Request body exceeds 64 KB limit." } },
      { status: 413 },
    );
  }

  let body: RedlineRequestBody;
  try {
    body = JSON.parse(rawBody) as RedlineRequestBody;
  } catch {
    return Response.json({ error: { message: "Invalid JSON payload" } }, { status: 400 });
  }

  const model = resolveRequestedModel(body.model);
  if (!model) {
    return Response.json(
      { error: { message: "Requested model is not available in this app." } },
      { status: 400 },
    );
  }

  let apiKey: string;
  try {
    apiKey = requiredEnv("THESYS_API_KEY");
  } catch {
    return Response.json(
      {
        error: {
          type: "invalid_api_key",
          message:
            "Missing THESYS_API_KEY. Run `npm run generate:apiKey` in your terminal (or create a key at https://console.thesys.dev/keys) and restart the server.",
        },
      },
      { status: 401 },
    );
  }
  const userPrompt = buildUserPrompt(body);

  let upstream: Response;
  try {
    upstream = await fetch("https://api.thesys.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: request.signal,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reach OpenUI Gateway.";
    return Response.json({ error: { message } }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    try {
      const parsed = JSON.parse(text);
      if (parsed?.error) {
        return Response.json({ error: parsed.error }, { status: upstream.status });
      }
    } catch {
      // Non-JSON error body
    }
    return Response.json(
      {
        error: {
          message: text || `OpenUI Gateway returned HTTP ${upstream.status}`,
          code: upstream.status,
        },
      },
      { status: upstream.status || 500 },
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = "";

      const sendEvent = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) continue;
            const dataStr = line.slice(5).trim();
            if (dataStr === "[DONE]") {
              sendEvent({ done: true });
              continue;
            }

            try {
              const chunk = JSON.parse(dataStr) as {
                error?: { message?: string; type?: string; code?: number | string };
                choices?: Array<{ delta?: { content?: string } }>;
              };

              if (chunk.error) {
                sendEvent({ error: chunk.error });
                continue;
              }

              const delta = chunk.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta.length > 0) {
                sendEvent({ delta });
              }
            } catch {
              // Ignore partial or non-JSON keep-alive comments
            }
          }
        }
        sendEvent({ done: true });
      } catch (err) {
        if (!request.signal.aborted) {
          const message = err instanceof Error ? err.message : "Stream interrupted";
          sendEvent({ error: { message } });
        }
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Content-Type-Options": "nosniff",
      Connection: "keep-alive",
    },
  });
}
