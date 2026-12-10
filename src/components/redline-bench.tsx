"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Renderer,
  type LibraryActionEvent,
  type ParseResult,
} from "@openuidev/react-lang";
import { ThemeProvider } from "@openuidev/react-ui";
import { library } from "@/lib/library";
import { redlineDarkTheme, redlineLightTheme } from "@/lib/theme";
import {
  SAMPLE_CONTRACTS,
  computeBaseScore,
  computeFairnessScore,
  parseRawContract,
  riskFromScore,
} from "@/lib/contracts";
import { diffWords } from "@/lib/diff";
import { DEFAULT_MODEL, MODEL_OPTIONS } from "@/lib/models";
import { useContractStore, type WorkspaceMode } from "@/store/use-contract-store";
import { ContractSheet } from "@/components/contract-sheet";
import { ClauseBoard } from "@/components/clause-board";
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
  const workspaceMode = useContractStore((s) => s.workspaceMode);
  const drawerOpen = useContractStore((s) => s.drawerOpen);
  const theme = useContractStore((s) => s.theme);
  const perspective = useContractStore((s) => s.perspective);
  const toast = useContractStore((s) => s.toast);
  const benchResponse = useContractStore((s) => s.benchResponse);
  const benchStreaming = useContractStore((s) => s.benchStreaming);
  const benchError = useContractStore((s) => s.benchError);
  const benchHeading = useContractStore((s) => s.benchHeading);

  const selectSampleContract = useContractStore((s) => s.selectSampleContract);
  const loadCustomContract = useContractStore((s) => s.loadCustomContract);
  const hydrateCurrentFromStorage = useContractStore((s) => s.hydrateCurrentFromStorage);
  const applyScanResults = useContractStore((s) => s.applyScanResults);
  const selectClause = useContractStore((s) => s.selectClause);
  const selectNextRiskyClause = useContractStore((s) => s.selectNextRiskyClause);
  const stepClause = useContractStore((s) => s.stepClause);
  const setWorkspaceMode = useContractStore((s) => s.setWorkspaceMode);
  const setDrawerOpen = useContractStore((s) => s.setDrawerOpen);
  const toggleTheme = useContractStore((s) => s.toggleTheme);
  const togglePerspective = useContractStore((s) => s.togglePerspective);
  const undoLastAction = useContractStore((s) => s.undoLastAction);
  const dismissToast = useContractStore((s) => s.dismissToast);

  const [selectedModel, setSelectedModel] = useState(DEFAULT_MODEL);
  const [goalInput, setGoalInput] = useState("");
  const [showLangSource, setShowLangSource] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [scanningCustom, setScanningCustom] = useState(false);
  const [parseMeta, setParseMeta] = useState<ParseResult["meta"] | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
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

  const activeClauseIndex = useMemo(
    () => contract.clauses.findIndex((c) => c.id === selectedClauseId),
    [contract.clauses, selectedClauseId],
  );
  const activeClause =
    activeClauseIndex >= 0 ? contract.clauses[activeClauseIndex] : null;

  const activeDiffTokens = useMemo(() => {
    if (!activeClause) return null;
    if (activeClause.proposedText.trim() === activeClause.originalText.trim()) {
      return null;
    }
    return diffWords(activeClause.originalText, activeClause.proposedText);
  }, [activeClause]);

  const quickGoals = GOAL_CHIPS_BY_CONTRACT[contract.id] ?? [
    "Fix all high-risk traps",
    "Make liability & payment mutual",
    "Simplify termination terms",
  ];

  const getEffectiveMeta = useCallback(() => {
    const state = useContractStore.getState();
    const isPrimary = state.perspective === "primary";
    return {
      title: state.contract.title,
      category: state.contract.category,
      parties: state.contract.parties,
      jurisdiction: state.contract.jurisdiction,
      yourRole: isPrimary ? state.contract.yourRole : state.contract.counterpartyRole,
      counterpartyRole: isPrimary ? state.contract.counterpartyRole : state.contract.yourRole,
    };
  }, []);

  const prefetchNextRisky = useCallback(
    async (fromClauseId: string) => {
      const state = useContractStore.getState();
      const idx = state.contract.clauses.findIndex((c) => c.id === fromClauseId);
      const ordered = [
        ...state.contract.clauses.slice(idx + 1),
        ...state.contract.clauses.slice(0, Math.max(0, idx)),
      ];
      const target =
        ordered.find((c) => c.currentRisk === "high" && c.status !== "accepted") ??
        ordered[0];
      if (!target) return;

      const cacheKey = `${state.contract.id}:${target.id}:${state.perspective}:${selectedModel}`;
      if (state.benchCache[cacheKey]) return;

      prefetchAbortRef.current?.abort();
      const controller = new AbortController();
      prefetchAbortRef.current = controller;

      try {
        const res = await fetch("/api/redline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "clause",
            model: selectedModel,
            contractMeta: getEffectiveMeta(),
            clause: target,
          }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let assembled = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.trim().startsWith("data:"));
            if (!line) continue;
            const raw = line.trim().slice(5).trim();
            if (!raw) continue;
            try {
              const parsed = JSON.parse(raw) as { delta?: string; error?: unknown };
              if (parsed.error) return;
              if (parsed.delta) assembled += parsed.delta;
            } catch {
              // Ignore malformed chunk
            }
          }
        }

        if (assembled.trim().length > 20) {
          useContractStore.getState().cacheBenchResponse(cacheKey, assembled);
        }
      } catch {
        // Silent background prefetch failure is harmless
      }
    },
    [getEffectiveMeta, selectedModel],
  );

  const streamBench = useCallback(
    async (opts: {
      heading: string;
      cacheKey?: string;
      forceFresh?: boolean;
      prefetchAfterClauseId?: string;
      payload: Record<string, unknown>;
    }) => {
      const store = useContractStore.getState();

      if (opts.cacheKey && !opts.forceFresh && store.benchCache[opts.cacheKey]) {
        abortRef.current?.abort();
        store.setBenchFromCache(opts.heading, store.benchCache[opts.cacheKey]);
        if (opts.prefetchAfterClauseId) {
          void prefetchNextRisky(opts.prefetchAfterClauseId);
        }
        return;
      }

      abortRef.current?.abort();
      prefetchAbortRef.current?.abort();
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
        if (opts.prefetchAfterClauseId) {
          void prefetchNextRisky(opts.prefetchAfterClauseId);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Network error while streaming OpenUI.";
        useContractStore.getState().failBenchStream(reqId, msg);
      }
    },
    [prefetchNextRisky, selectedModel],
  );

  const inspectClause = useCallback(
    (clauseId: string, forceFresh = false, openDrawerIfBoard = false) => {
      const state = useContractStore.getState();
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause) return;

      selectClause(clauseId);
      if (openDrawerIfBoard && state.workspaceMode === "board") {
        setDrawerOpen(true);
      }

      const heading = `§${clause.number} · ${clause.title}`;
      const cacheKey = `${state.contract.id}:${clause.id}:${state.perspective}:${selectedModel}`;

      const run = (overrideFresh: boolean) =>
        void streamBench({
          heading,
          cacheKey,
          forceFresh: overrideFresh,
          prefetchAfterClauseId: clause.id,
          payload: {
            mode: "clause",
            contractMeta: getEffectiveMeta(),
            clause,
          },
        });

      lastRequestRef.current = () => run(true);
      run(forceFresh);
    },
    [getEffectiveMeta, selectClause, selectedModel, setDrawerOpen, streamBench],
  );

  const handleStepClause = useCallback(
    (direction: -1 | 1) => {
      const nextId = stepClause(direction);
      if (nextId) {
        inspectClause(nextId, false, true);
      }
    },
    [inspectClause, stepClause],
  );

  const runGlobalGoal = useCallback(
    (goalText: string) => {
      const trimmed = goalText.trim();
      if (!trimmed) return;
      const state = useContractStore.getState();
      if (state.workspaceMode === "board") {
        setDrawerOpen(true);
      }

      const run = () =>
        void streamBench({
          heading: `Playbook · ${trimmed}`,
          payload: {
            mode: "goal",
            goal: trimmed,
            contractMeta: getEffectiveMeta(),
            clauses: state.contract.clauses,
          },
        });

      lastRequestRef.current = run;
      run();
    },
    [getEffectiveMeta, setDrawerOpen, streamBench],
  );

  const draftCounterOffer = useCallback(() => {
    const state = useContractStore.getState();
    if (state.workspaceMode === "board") {
      setDrawerOpen(true);
    }

    const run = () =>
      void streamBench({
        heading: "Counter-Offer Email",
        payload: {
          mode: "counter_offer",
          tone: "Collaborative, concise, and practical",
          contractMeta: getEffectiveMeta(),
          clauses: state.contract.clauses,
        },
      });

    lastRequestRef.current = run;
    run();
  }, [getEffectiveMeta, setDrawerOpen, streamBench]);

  // Restore saved drafts from localStorage and auto-stream #1 clause on initial mount.
  useEffect(() => {
    if (initialBootRef.current) return;
    initialBootRef.current = true;
    hydrateCurrentFromStorage();
    const firstId = useContractStore.getState().contract.clauses[0]?.id;
    if (firstId) {
      inspectClause(firstId);
    }
  }, [hydrateCurrentFromStorage, inspectClause]);

  // Auto-dismiss status toast after 6 seconds.
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => dismissToast(), 6000);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);

  // Keyboard shortcuts: Escape closes Board drawer; Alt+ArrowLeft / Alt+ArrowRight slides cards.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && drawerOpen && !pasteOpen) {
        setDrawerOpen(false);
        return;
      }
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        handleStepClause(e.key === "ArrowLeft" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, pasteOpen, setDrawerOpen, handleStepClause]);

  const handleContractSwitch = (nextId: string) => {
    prefetchAbortRef.current?.abort();
    selectSampleContract(nextId);
    setGoalInput("");
    const firstId = useContractStore.getState().contract.clauses[0]?.id;
    if (firstId) {
      inspectClause(firstId);
    }
  };

  const handleTogglePerspective = () => {
    prefetchAbortRef.current?.abort();
    togglePerspective();
    const currentId = useContractStore.getState().selectedClauseId;
    if (currentId) {
      inspectClause(currentId, false, workspaceMode === "board" && drawerOpen);
    }
  };

  const activeRoleLabel =
    perspective === "primary" ? contract.yourRole : contract.counterpartyRole;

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
        inspectClause(topRisk.id, true, true);
      }
    }
  };

  const handleRendererAction = useCallback(
    (event: LibraryActionEvent<typeof library>) => {
      if (event.type === "NextRiskyClause") {
        const nextId = selectNextRiskyClause();
        if (nextId) inspectClause(nextId, false, true);
      } else if (
        event.type === "InspectClause" &&
        typeof event.params?.clauseId === "string"
      ) {
        inspectClause(event.params.clauseId, false, true);
      }
    },
    [inspectClause, selectNextRiskyClause],
  );

  const isSampleContract = SAMPLE_CONTRACTS.some((c) => c.id === contract.id);

  const benchInner = (isDrawer: boolean) => (
    <>
      <div className="rb-bench-bar">
        <div className="rb-bench-bar-left">
          <span className="rb-openui-badge">OPENUI</span>
          <div className="rb-bench-title-group">
            <span className="rb-bench-active-name">{benchHeading}</span>
            <span className="rb-bench-provenance">
              Controls generated for {activeRoleLabel}
            </span>
          </div>
        </div>

        <div className="rb-bench-bar-right">
          {benchStreaming && <span className="rb-stream-pill">Streaming</span>}

          <div className="rb-stepper" aria-label="Slide between clauses">
            <button
              type="button"
              className="rb-stepper-btn"
              aria-label="Previous clause (Alt+Left)"
              title="Previous clause (Alt+Left)"
              onClick={() => handleStepClause(-1)}
            >
              ←
            </button>
            <span className="rb-mono rb-stepper-count">
              {activeClauseIndex >= 0 ? activeClauseIndex + 1 : 1}/{contract.clauses.length}
            </span>
            <button
              type="button"
              className="rb-stepper-btn"
              aria-label="Next clause (Alt+Right)"
              title="Next clause (Alt+Right)"
              onClick={() => handleStepClause(1)}
            >
              →
            </button>
          </div>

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
                inspectClause(selectedClauseId, true, isDrawer);
              }
            }}
          >
            Re-run
          </button>
          {isDrawer && (
            <button
              type="button"
              className="rb-btn rb-btn--secondary rb-btn--sm"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close clause drawer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div className="rb-bench-scroll">
        {isDrawer && activeClause && (
          <section className="rb-drawer-diff-strip" aria-label="Live redline preview">
            <div className="rb-drawer-diff-head">
              <span className="rb-meta-label">Live Clause Preview</span>
              <span className="rb-mono rb-score-chip">
                §{activeClause.number} · {activeClause.currentScore}/100
              </span>
            </div>
            <p className="rb-drawer-diff-prose">
              {activeDiffTokens
                ? activeDiffTokens.map((token, idx) => {
                    if (token.type === "delete") {
                      return (
                        <del key={idx} className="rb-diff-del">
                          {token.value}
                        </del>
                      );
                    }
                    if (token.type === "insert") {
                      return (
                        <ins key={idx} className="rb-diff-add">
                          {token.value}
                        </ins>
                      );
                    }
                    return <React.Fragment key={idx}>{token.value}</React.Fragment>;
                  })
                : activeClause.originalText}
            </p>
          </section>
        )}

        {showLangSource && (
          <div className="rb-lang-box">
            {parseMeta && (
              <div className="rb-lang-meta rb-mono">
                <span>{parseMeta.statementCount} statements</span>
                <span>·</span>
                <span
                  className={
                    parseMeta.errors.length === 0 ? "rb-delta-pos" : "rb-risk-text-high"
                  }
                >
                  {parseMeta.errors.length} errors
                </span>
                <span>·</span>
                <span>{parseMeta.unresolved.length} unresolved</span>
                <span>·</span>
                <span>{parseMeta.incomplete ? "streaming AST" : "valid AST"}</span>
              </div>
            )}
            <pre className="rb-lang-drawer rb-mono">
              {benchResponse || "// Waiting for OpenUI Lang stream…"}
            </pre>
          </div>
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
          <div className="rb-skeleton-stack" role="status" aria-label={`Streaming OpenUI controls for ${benchHeading}`}>
            <div className="rb-skeleton-card">
              <div className="rb-skel-row">
                <span className="rb-skel-pill" />
                <span className="rb-skel-chip" />
              </div>
              <span className="rb-skel-line rb-skel-line--lg" />
              <span className="rb-skel-line" />
              <div className="rb-skel-grid">
                <span className="rb-skel-box" />
                <span className="rb-skel-box" />
              </div>
            </div>
            <div className="rb-skeleton-card">
              <span className="rb-skel-line rb-skel-line--md" />
              <span className="rb-skel-bar" />
              <div className="rb-skel-stops">
                <span className="rb-skel-stop" />
                <span className="rb-skel-stop" />
                <span className="rb-skel-stop" />
              </div>
            </div>
            <p className="rb-muted-text rb-mono" style={{ fontSize: 11, textAlign: "center" }}>
              Streaming bespoke OpenUI controls for {benchHeading}…
            </p>
          </div>
        ) : benchResponse ? (
          <Renderer
            library={library}
            response={benchResponse}
            isStreaming={benchStreaming}
            onAction={handleRendererAction}
            onParseResult={(result) => setParseMeta(result?.meta ?? null)}
            onError={(errors) => {
              if (process.env.NODE_ENV === "development" && errors.length > 0) {
                console.warn("[RedlineBench OpenUI errors]", errors);
              }
            }}
          />
        ) : (
          <div className="rb-loading-box">
            Click any clause to stream live redline controls.
          </div>
        )}

        <p className="rb-disclaimer" style={{ marginTop: 18 }}>
          RedlineBench drafts negotiation wording for speed and clarity—not formal legal advice.
        </p>
      </div>
    </>
  );

  return (
    <ThemeProvider
      mode={theme}
      lightTheme={redlineLightTheme}
      darkTheme={redlineDarkTheme}
    >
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

          <div className="rb-segmented" role="tablist" aria-label="Workspace mode">
            {(
              [
                { id: "document", label: "Document" },
                { id: "board", label: "Board" },
              ] as Array<{ id: WorkspaceMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={workspaceMode === tab.id}
                className={`rb-seg-btn ${workspaceMode === tab.id ? "is-active" : ""}`}
                onClick={() => setWorkspaceMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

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
            Upload / Paste
          </button>

          <button
            type="button"
            className={`rb-perspective-btn ${perspective === "counterparty" ? "is-flipped" : ""}`}
            onClick={handleTogglePerspective}
            title={`Switch negotiation side between ${contract.yourRole} and ${contract.counterpartyRole}`}
          >
            <span className="rb-perspective-kicker">As</span>
            <span className="rb-perspective-role">{activeRoleLabel}</span>
            <span aria-hidden="true">⇄</span>
          </button>
        </div>

        <div className="rb-topbar-right">
          <div
            className="rb-fairness-meter"
            aria-label={`Contract fairness score ${fairnessScore} out of 100`}
          >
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

      {workspaceMode === "document" ? (
        <main className="rb-workspace">
          <ContractSheet onSelectClause={(id) => inspectClause(id)} />

          <aside className="rb-bench-pane" aria-label="OpenUI Clause Bench">
            {benchInner(false)}
          </aside>
        </main>
      ) : (
        <main className="rb-board-workspace">
          <ClauseBoard onOpenClause={(id) => inspectClause(id, false, true)} />

          <div
            className={`rb-drawer-backdrop ${drawerOpen ? "is-open" : ""}`}
            aria-hidden={!drawerOpen}
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            className={`rb-drawer ${drawerOpen ? "is-open" : ""}`}
            role="dialog"
            aria-modal="false"
            aria-label="OpenUI Clause Bench Drawer"
            aria-hidden={!drawerOpen}
          >
            {benchInner(true)}
          </aside>
        </main>
      )}

      {toast && (
        <div className="rb-toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.canUndo && (
            <button
              type="button"
              className="rb-toast-undo"
              onClick={undoLastAction}
            >
              Undo
            </button>
          )}
          <button
            type="button"
            className="rb-toast-close"
            aria-label="Dismiss notification"
            onClick={dismissToast}
          >
            ×
          </button>
        </div>
      )}

      <PasteContractModal
        open={pasteOpen}
        scanning={scanningCustom}
        onClose={() => setPasteOpen(false)}
        onSubmit={handleCustomContractSubmit}
      />
      </div>
    </ThemeProvider>
  );
}
