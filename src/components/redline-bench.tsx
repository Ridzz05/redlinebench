"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Renderer, type LibraryActionEvent } from "@openuidev/react-lang";
import { library } from "@/lib/library";
import {
  SAMPLE_CONTRACTS,
  computeBaseScore,
  computeFairnessScore,
  parseRawContract,
  riskFromScore,
} from "@/lib/contracts";
import { DEFAULT_MODEL, MODEL_OPTIONS } from "@/lib/models";
import { useContractStore } from "@/store/use-contract-store";
import { ContractSheet } from "@/components/contract-sheet";
import { PasteContractModal } from "@/components/paste-contract-modal";

const GOAL_CHIPS_BY_CONTRACT: Record<string, string[]> = {
  "freelance-dev": [
    "Protect my IP & portfolio",
    "Cap liability at 1x & Net-30",
    "Fix all high-risk traps",
  ],
  "apartment-lease": [
    "Block auto-renewal & 15% hike",
    "Require 24h entry notice & fair deposit",
    "Fix all landlord traps",
  ],
  "saas-msa": [
    "Opt out of AI model training",
    "Cap renewal hike & raise breach liability",
    "Audit all vendor traps",
  ],
};

export default function RedlineBench() {
  const contract = useContractStore((s) => s.contract);
  const selectedClauseId = useContractStore((s) => s.selectedClauseId);
  const theme = useContractStore((s) => s.theme);
  const benchResponse = useContractStore((s) => s.benchResponse);
  const benchStreaming = useContractStore((s) => s.benchStreaming);
  const benchError = useContractStore((s) => s.benchError);
  const benchHeading = useContractStore((s) => s.benchHeading);

  const selectSampleContract = useContractStore((s) => s.selectSampleContract);
  const loadCustomContract = useContractStore((s) => s.loadCustomContract);
  const applyScanResults = useContractStore((s) => s.applyScanResults);
  const selectClause = useContractStore((s) => s.selectClause);
  const selectNextRiskyClause = useContractStore((s) => s.selectNextRiskyClause);
  const toggleTheme = useContractStore((s) => s.toggleTheme);

  const [selectedModel, setSelectedModel] = useState(DEFAULT_MODEL);
  const [goalInput, setGoalInput] = useState("");
  const [showLangSource, setShowLangSource] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [scanningCustom, setScanningCustom] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const lastRequestRef = useRef<(() => void) | null>(null);
  const initialBootRef = useRef(false);

  const fairnessScore = useMemo(
    () => computeFairnessScore(contract.clauses),
    [contract.clauses],
  );
  const baseScore = useMemo(
    () => computeBaseScore(contract.clauses),
    [contract.clauses],
  );
  const fairnessRisk = riskFromScore(fairnessScore);

  const quickGoals = GOAL_CHIPS_BY_CONTRACT[contract.id] ?? [
    "Fix all high-risk traps",
    "Make liability & payment mutual",
    "Simplify termination terms",
  ];

  const streamBench = useCallback(
    async (opts: {
      heading: string;
      cacheKey?: string;
      forceFresh?: boolean;
      payload: Record<string, unknown>;
    }) => {
      const store = useContractStore.getState();

      if (opts.cacheKey && !opts.forceFresh && store.benchCache[opts.cacheKey]) {
        abortRef.current?.abort();
        store.setBenchFromCache(opts.heading, store.benchCache[opts.cacheKey]);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const reqId = store.startBenchStream(opts.heading);

      try {
        const res = await fetch("/api/redline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...opts.payload, model: selectedModel }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          const msg =
            data?.error?.message || `OpenUI Gateway request failed (HTTP ${res.status}).`;
          useContractStore.getState().failBenchStream(reqId, msg);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame
              .split("\n")
              .find((l) => l.trim().startsWith("data:"));
            if (!line) continue;
            const raw = line.trim().slice(5).trim();
            if (!raw) continue;

            try {
              const parsed = JSON.parse(raw) as {
                delta?: string;
                done?: boolean;
                error?: { message?: string; type?: string };
              };

              if (parsed.error) {
                const errText = parsed.error.type
                  ? `[${parsed.error.type}] ${parsed.error.message || "Gateway error"}`
                  : parsed.error.message || "OpenUI Gateway error";
                useContractStore.getState().failBenchStream(reqId, errText);
                return;
              }

              if (parsed.delta) {
                useContractStore.getState().appendBenchChunk(reqId, parsed.delta);
              }
            } catch {
              // Ignore malformed keep-alive chunk
            }
          }
        }

        useContractStore.getState().finishBenchStream(reqId, opts.cacheKey);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Network error while streaming OpenUI.";
        useContractStore.getState().failBenchStream(reqId, msg);
      }
    },
    [selectedModel],
  );

  const inspectClause = useCallback(
    (clauseId: string, forceFresh = false) => {
      const { contract: activeDoc } = useContractStore.getState();
      const clause = activeDoc.clauses.find((c) => c.id === clauseId);
      if (!clause) return;

      selectClause(clauseId);
      const heading = `§${clause.number} · ${clause.title}`;
      const cacheKey = `${activeDoc.id}:${clause.id}:${selectedModel}`;

      const run = (overrideFresh: boolean) =>
        void streamBench({
          heading,
          cacheKey,
          forceFresh: overrideFresh,
          payload: {
            mode: "clause",
            contractMeta: {
              title: activeDoc.title,
              category: activeDoc.category,
              parties: activeDoc.parties,
              jurisdiction: activeDoc.jurisdiction,
              counterpartyRole: activeDoc.counterpartyRole,
              yourRole: activeDoc.yourRole,
            },
            clause,
          },
        });

      lastRequestRef.current = () => run(true);
      run(forceFresh);
    },
    [selectClause, selectedModel, streamBench],
  );

  const runGlobalGoal = useCallback(
    (goalText: string) => {
      const trimmed = goalText.trim();
      if (!trimmed) return;
      const { contract: activeDoc } = useContractStore.getState();

      const run = () =>
        void streamBench({
          heading: `Playbook · ${trimmed}`,
          payload: {
            mode: "goal",
            goal: trimmed,
            contractMeta: {
              title: activeDoc.title,
              category: activeDoc.category,
              parties: activeDoc.parties,
              jurisdiction: activeDoc.jurisdiction,
              counterpartyRole: activeDoc.counterpartyRole,
              yourRole: activeDoc.yourRole,
            },
            clauses: activeDoc.clauses,
          },
        });

      lastRequestRef.current = run;
      run();
    },
    [streamBench],
  );

  const draftCounterOffer = useCallback(() => {
    const { contract: activeDoc } = useContractStore.getState();
    const run = () =>
      void streamBench({
        heading: "Counter-Offer Email",
        payload: {
          mode: "counter_offer",
          tone: "Collaborative, concise, and practical",
          contractMeta: {
            title: activeDoc.title,
            category: activeDoc.category,
            parties: activeDoc.parties,
            jurisdiction: activeDoc.jurisdiction,
            counterpartyRole: activeDoc.counterpartyRole,
            yourRole: activeDoc.yourRole,
          },
          clauses: activeDoc.clauses,
        },
      });

    lastRequestRef.current = run;
    run();
  }, [streamBench]);

  // Auto-stream the #1 clause on initial page mount so judges immediately see live OpenUI controls.
  useEffect(() => {
    if (initialBootRef.current) return;
    initialBootRef.current = true;
    const firstId = useContractStore.getState().contract.clauses[0]?.id;
    if (firstId) {
      inspectClause(firstId);
    }
  }, [inspectClause]);

  const handleContractSwitch = (nextId: string) => {
    selectSampleContract(nextId);
    setGoalInput("");
    const firstId = useContractStore.getState().contract.clauses[0]?.id;
    if (firstId) {
      inspectClause(firstId);
    }
  };

  const handleCustomContractSubmit = async (title: string, rawText: string) => {
    setScanningCustom(true);
    const parsed = parseRawContract(rawText, title);
    loadCustomContract(parsed);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractTitle: parsed.title,
          model: selectedModel,
          clauses: parsed.clauses.map((c) => ({
            id: c.id,
            number: c.number,
            title: c.title,
            originalText: c.originalText,
          })),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          scans?: Array<{
            id: string;
            title?: string;
            risk: "high" | "medium" | "low";
            score: number;
            trapSummary: string;
          }>;
        };
        if (Array.isArray(data.scans) && data.scans.length > 0) {
          applyScanResults(data.scans);
        }
      }
    } catch {
      // Proceed even if optional risk scan fails
    } finally {
      setScanningCustom(false);
      setPasteOpen(false);
      const clauses = useContractStore.getState().contract.clauses;
      const topRisk =
        clauses.find((c) => c.currentRisk === "high") ?? clauses[0];
      if (topRisk) {
        inspectClause(topRisk.id, true);
      }
    }
  };

  const handleRendererAction = useCallback(
    (event: LibraryActionEvent<typeof library>) => {
      if (event.type === "NextRiskyClause") {
        const nextId = selectNextRiskyClause();
        if (nextId) inspectClause(nextId);
      } else if (
        event.type === "InspectClause" &&
        typeof event.params?.clauseId === "string"
      ) {
        inspectClause(event.params.clauseId);
      }
    },
    [inspectClause, selectNextRiskyClause],
  );

  const isSampleContract = SAMPLE_CONTRACTS.some((c) => c.id === contract.id);

  return (
    <div className="rb-shell" data-theme={theme}>
      <header className="rb-topbar">
        <div className="rb-topbar-left">
          <div className="rb-brand">
            <span className="rb-brand-mark" aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path
                  d="M2.5 13.5L6.2 12.6L13.5 5.3L10.7 2.5L3.4 9.8L2.5 13.5Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path d="M9.5 3.7L12.3 6.5" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </span>
            <span>RedlineBench</span>
          </div>

          <span className="rb-divider-v" aria-hidden="true" />

          <select
            id="contract-preset"
            name="contractPreset"
            aria-label="Select contract preset"
            className="rb-select"
            value={isSampleContract ? contract.id : "__custom__"}
            onChange={(e) => {
              if (e.target.value !== "__custom__") {
                handleContractSwitch(e.target.value);
              }
            }}
          >
            {SAMPLE_CONTRACTS.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title}
              </option>
            ))}
            {!isSampleContract && (
              <option value="__custom__">{contract.title}</option>
            )}
          </select>

          <button
            type="button"
            className="rb-btn rb-btn--secondary rb-btn--sm"
            onClick={() => setPasteOpen(true)}
          >
            Paste Contract
          </button>
        </div>

        <div className="rb-topbar-right">
          <div className="rb-fairness-meter" aria-label={`Contract fairness score ${fairnessScore} out of 100`}>
            <span className="rb-fairness-label">Fairness</span>
            <div className="rb-fairness-bar">
              <div
                className={`rb-fairness-fill rb-fairness-fill--${fairnessRisk}`}
                style={{ width: `${fairnessScore}%` }}
              />
            </div>
            <span className="rb-mono rb-fairness-nums">
              {fairnessScore > baseScore && (
                <span className="rb-muted-text">{baseScore}→</span>
              )}
              <span>{fairnessScore}/100</span>
            </span>
          </div>

          <select
            id="gateway-model"
            name="gatewayModel"
            aria-label="OpenUI Gateway model"
            className="rb-select rb-select--compact"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
          >
            {MODEL_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.badge ? ` (${m.badge})` : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="rb-btn rb-btn--ghost rb-btn--sm"
            onClick={toggleTheme}
            aria-label="Toggle light or dark desk theme"
          >
            {theme === "light" ? "Dark Desk" : "Paper Desk"}
          </button>
        </div>
      </header>

      <div className="rb-command-strip">
        <form
          className="rb-command-form"
          onSubmit={(e) => {
            e.preventDefault();
            runGlobalGoal(goalInput);
          }}
        >
          <input
            id="negotiation-goal"
            name="negotiationGoal"
            type="text"
            className="rb-command-input"
            placeholder="State a negotiation goal across this contract (e.g. 'Protect my IP, cap liability at 1x, Net-30')…"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
          />
          <button
            type="submit"
            className="rb-btn rb-btn--primary rb-btn--sm"
            disabled={!goalInput.trim() || benchStreaming}
          >
            Run Playbook
          </button>
        </form>

        <div className="rb-command-chips">
          {quickGoals.map((goal) => (
            <button
              key={goal}
              type="button"
              className="rb-chip"
              disabled={benchStreaming}
              onClick={() => {
                setGoalInput(goal);
                runGlobalGoal(goal);
              }}
            >
              {goal}
            </button>
          ))}
          <button
            type="button"
            className="rb-btn rb-btn--secondary rb-btn--sm"
            disabled={benchStreaming}
            onClick={draftCounterOffer}
          >
            Draft Counter-Offer
          </button>
        </div>
      </div>

      <main className="rb-workspace">
        <ContractSheet onSelectClause={(id) => inspectClause(id)} />

        <aside className="rb-bench-pane" aria-label="OpenUI Clause Bench">
          <div className="rb-bench-bar">
            <div className="rb-bench-bar-left">
              <span className="rb-bench-kicker">OpenUI Bench</span>
              <span className="rb-bench-active-name">{benchHeading}</span>
            </div>

            <div className="rb-bench-bar-right">
              {benchStreaming && <span className="rb-stream-pill">Streaming</span>}
              <button
                type="button"
                className={`rb-btn rb-btn--ghost rb-btn--sm ${
                  showLangSource ? "rb-btn--applied" : ""
                }`}
                onClick={() => setShowLangSource((v) => !v)}
                title="Inspect live OpenUI Lang program"
              >
                {"<> Lang"}
              </button>
              <button
                type="button"
                className="rb-btn rb-btn--ghost rb-btn--sm"
                disabled={benchStreaming}
                onClick={() => {
                  if (lastRequestRef.current) {
                    lastRequestRef.current();
                  } else if (selectedClauseId) {
                    inspectClause(selectedClauseId, true);
                  }
                }}
              >
                Re-run
              </button>
            </div>
          </div>

          <div className="rb-bench-scroll">
            {showLangSource && (
              <pre className="rb-lang-drawer rb-mono">
                {benchResponse || "// Waiting for OpenUI Lang stream…"}
              </pre>
            )}

            {benchError ? (
              <div className="rb-error-box" role="alert">
                <strong>OpenUI Gateway Error</strong>
                <p>{benchError}</p>
                <div>
                  <button
                    type="button"
                    className="rb-btn rb-btn--secondary rb-btn--sm"
                    onClick={() => lastRequestRef.current?.()}
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : !benchResponse && benchStreaming ? (
              <div className="rb-loading-box">
                Streaming interactive OpenUI controls for {benchHeading}…
              </div>
            ) : benchResponse ? (
              <Renderer
                library={library}
                response={benchResponse}
                isStreaming={benchStreaming}
                onAction={handleRendererAction}
                onError={(errors) => {
                  if (process.env.NODE_ENV === "development" && errors.length > 0) {
                    console.warn("[RedlineBench OpenUI errors]", errors);
                  }
                }}
              />
            ) : (
              <div className="rb-loading-box">
                Click any clause in the contract on the left to stream live redline controls.
              </div>
            )}

            <p className="rb-disclaimer" style={{ marginTop: 18 }}>
              RedlineBench drafts negotiation wording for speed and clarity—not formal legal advice.
            </p>
          </div>
        </aside>
      </main>

      <PasteContractModal
        open={pasteOpen}
        scanning={scanningCustom}
        onClose={() => setPasteOpen(false)}
        onSubmit={handleCustomContractSubmit}
      />
    </div>
  );
}
