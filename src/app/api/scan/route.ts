import { requiredEnv } from "@/lib/env";
import { resolveRequestedModel } from "@/lib/models";

export const runtime = "nodejs";

interface ScanClauseInput {
  id: string;
  number: string;
  title: string;
  originalText: string;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (rawBody.length > 64_000) {
    return Response.json(
      { error: { message: "Request body exceeds 64 KB limit." } },
      { status: 413 },
    );
  }

  let body: { clauses?: ScanClauseInput[]; model?: unknown; contractTitle?: string };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: { message: "Invalid JSON payload" } }, { status: 400 });
  }

  if (!Array.isArray(body.clauses) || body.clauses.length === 0) {
    return Response.json(
      { error: { message: "clauses must be a non-empty array" } },
      { status: 400 },
    );
  }

  const model = resolveRequestedModel(body.model);
  if (!model) {
    return Response.json(
      { error: { message: "Requested model is not available." } },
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
            "Missing THESYS_API_KEY. Run `npm run generate:apiKey` in your terminal and restart the server.",
        },
      },
      { status: 401 },
    );
  }

  const prompt = [
    `Analyze each clause of "${body.contractTitle || "Contract"}" from the signer's perspective.`,
    `Return ONLY a raw JSON array (no markdown fences) where each item has:`,
    `{ "id": string, "title": string (short 2-5 word clause name), "risk": "high" | "medium" | "low", "score": number (10 to 95, where lower = more unfair/risky), "trapSummary": string (one concise sentence under 16 words) }`,
    "",
    `Clauses:`,
    ...body.clauses.map((c) => `- id: "${c.id}" | ${c.number} ${c.title}: ${c.originalText}`),
  ].join("\n");

  const upstream = await fetch("https://api.thesys.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: false,
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content:
            "You are a legal contract risk scanner. Respond strictly with valid JSON array only.",
        },
        { role: "user", content: prompt },
      ],
    }),
    signal: request.signal,
  });

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => "");
    try {
      const parsed = JSON.parse(text);
      if (parsed?.error) {
        return Response.json({ error: parsed.error }, { status: upstream.status });
      }
    } catch {
      // ignore
    }
    return Response.json(
      { error: { message: text || `Gateway HTTP ${upstream.status}` } },
      { status: upstream.status },
    );
  }

  const data = (await upstream.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content?.trim() ?? "[]";
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      const validRisks = new Set(["high", "medium", "low"]);
      const scans = parsed
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).id === "string",
        )
        .map((item) => ({
          id: String(item.id),
          title: typeof item.title === "string" ? item.title.slice(0, 80) : undefined,
          risk: validRisks.has(String(item.risk))
            ? (String(item.risk) as "high" | "medium" | "low")
            : "medium",
          score:
            typeof item.score === "number" && Number.isFinite(item.score)
              ? Math.max(5, Math.min(98, Math.round(item.score)))
              : 50,
          trapSummary:
            typeof item.trapSummary === "string"
              ? item.trapSummary.slice(0, 180)
              : "Click to inspect and redline this clause.",
        }));
      return Response.json({ scans });
    }
  } catch {
    // Fall back gracefully if model returned partial JSON
  }

  return Response.json({ scans: [] });
}
