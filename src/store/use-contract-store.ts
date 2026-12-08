import { create } from "zustand";
import {
  SAMPLE_CONTRACTS,
  riskFromScore,
  type ContractDocument,
  type RiskLevel,
} from "@/lib/contracts";

export type ViewMode = "diff" | "clean" | "original";
export type ThemeMode = "light" | "dark";

interface SafeguardEntry {
  text: string;
  delta: number;
  summary: string;
}

interface ClauseDraftState {
  /** Text chosen by a slider or position selector (falls back to originalText). */
  baseDraftText: string | null;
  baseDraftDelta: number;
  baseSummary?: string;
  /** Optional additive clauses toggled via SafeguardToggle switches. */
  safeguards: Record<string, SafeguardEntry>;
  /** Tracks active UI selections so controls stay synced when re-rendering. */
  sliderStops: Record<string, number>;
  selectedPositions: Record<string, string>;
}

function emptyDraft(): ClauseDraftState {
  return {
    baseDraftText: null,
    baseDraftDelta: 0,
    safeguards: {},
    sliderStops: {},
    selectedPositions: {},
  };
}

function clampScore(value: number): number {
  return Math.max(5, Math.min(98, Math.round(value)));
}

function materializeClause(
  originalText: string,
  baseScore: number,
  draft: ClauseDraftState,
): { proposedText: string; currentScore: number; currentRisk: RiskLevel; changeSummary?: string } {
  const core = draft.baseDraftText ?? originalText;
  const extras = Object.values(draft.safeguards);
  const parts = [core.trim(), ...extras.map((e) => e.text.trim())].filter(Boolean);
  const proposedText = parts.join(" ");

  const extraDelta = extras.reduce((sum, e) => sum + e.delta, 0);
  const currentScore = clampScore(baseScore + draft.baseDraftDelta + extraDelta);
  const currentRisk = riskFromScore(currentScore);

  const summaryParts = [draft.baseSummary, ...extras.map((e) => e.summary)].filter(Boolean);
  return {
    proposedText,
    currentScore,
    currentRisk,
    changeSummary: summaryParts.length > 0 ? summaryParts.join("; ") : undefined,
  };
}

function cloneContract(doc: ContractDocument): ContractDocument {
  return {
    ...doc,
    clauses: doc.clauses.map((c) => ({ ...c })),
  };
}

export interface ContractStore {
  contract: ContractDocument;
  drafts: Record<string, ClauseDraftState>;
  selectedClauseId: string | null;
  viewMode: ViewMode;
  theme: ThemeMode;

  benchResponse: string;
  benchStreaming: boolean;
  benchError: string | null;
  benchHeading: string;
  benchCache: Record<string, string>;

  /** Incremented whenever a new bench request starts so stale streams ignore chunks. */
  requestCounter: number;

  selectSampleContract: (contractId: string) => void;
  loadCustomContract: (doc: ContractDocument) => void;
  applyScanResults: (
    scans: Array<{ id: string; title?: string; risk: RiskLevel; score: number; trapSummary: string }>,
  ) => void;

  selectClause: (clauseId: string | null) => void;
  selectNextRiskyClause: () => string | null;
  setViewMode: (mode: ViewMode) => void;
  toggleTheme: () => void;

  applySliderStop: (params: {
    clauseId: string;
    controlKey: string;
    stopIndex: number;
    rewrittenText: string;
    riskDelta: number;
    summary: string;
  }) => void;

  applyPositionChoice: (params: {
    clauseId: string;
    controlKey: string;
    optionId: string;
    rewrittenText: string;
    riskDelta: number;
    summary: string;
  }) => void;

  toggleSafeguard: (params: {
    clauseId: string;
    safeguardKey: string;
    enabled: boolean;
    appendText: string;
    riskDelta: number;
    summary: string;
  }) => void;

  applyBulkPatches: (
    patches: Array<{
      clauseId: string;
      rewrittenText: string;
      riskDelta: number;
      changeSummary: string;
    }>,
  ) => void;

  acceptClause: (clauseId: string) => void;
  revertClause: (clauseId: string) => void;
  revertAllClauses: () => void;

  startBenchStream: (heading: string) => number;
  appendBenchChunk: (requestId: number, chunk: string) => void;
  finishBenchStream: (requestId: number, cacheKey?: string) => void;
  failBenchStream: (requestId: number, error: string) => void;
  setBenchFromCache: (heading: string, response: string) => void;
}

const initialContract = cloneContract(SAMPLE_CONTRACTS[0]);

export const useContractStore = create<ContractStore>((set, get) => ({
  contract: initialContract,
  drafts: {},
  selectedClauseId: initialContract.clauses[0]?.id ?? null,
  viewMode: "diff",
  theme: "light",

  benchResponse: "",
  benchStreaming: false,
  benchError: null,
  benchHeading: initialContract.clauses[0]
    ? `${initialContract.clauses[0].number} · ${initialContract.clauses[0].title}`
    : "Clause Bench",
  benchCache: {},
  requestCounter: 0,

  selectSampleContract: (contractId) => {
    const found = SAMPLE_CONTRACTS.find((c) => c.id === contractId);
    if (!found) return;
    const next = cloneContract(found);
    const first = next.clauses[0] ?? null;
    set((s) => ({
      contract: next,
      drafts: {},
      selectedClauseId: first?.id ?? null,
      benchResponse: "",
      benchStreaming: false,
      benchError: null,
      benchHeading: first ? `${first.number} · ${first.title}` : next.title,
      requestCounter: s.requestCounter + 1,
    }));
  },

  loadCustomContract: (doc) => {
    const next = cloneContract(doc);
    const first = next.clauses[0] ?? null;
    set((s) => ({
      contract: next,
      drafts: {},
      selectedClauseId: first?.id ?? null,
      benchResponse: "",
      benchStreaming: false,
      benchError: null,
      benchHeading: first ? `${first.number} · ${first.title}` : next.title,
      requestCounter: s.requestCounter + 1,
    }));
  },

  applyScanResults: (scans) => {
    const byId = new Map(scans.map((s) => [s.id, s]));
    set((state) => ({
      contract: {
        ...state.contract,
        clauses: state.contract.clauses.map((clause) => {
          const hit = byId.get(clause.id);
          if (!hit) return clause;
          const clamped = clampScore(hit.score);
          return {
            ...clause,
            title: hit.title?.trim() || clause.title,
            baseRisk: hit.risk,
            currentRisk: clause.status === "unreviewed" ? hit.risk : clause.currentRisk,
            baseScore: clamped,
            currentScore: clause.status === "unreviewed" ? clamped : clause.currentScore,
            trapSummary: hit.trapSummary || clause.trapSummary,
          };
        }),
      },
    }));
  },

  selectClause: (clauseId) => set({ selectedClauseId: clauseId }),

  selectNextRiskyClause: () => {
    const { contract, selectedClauseId } = get();
    const clauses = contract.clauses;
    if (clauses.length === 0) return null;
    const currentIndex = clauses.findIndex((c) => c.id === selectedClauseId);
    const ordered = [
      ...clauses.slice(currentIndex + 1),
      ...clauses.slice(0, Math.max(0, currentIndex)),
    ];
    const next =
      ordered.find((c) => c.currentRisk === "high" && c.status !== "accepted") ??
      ordered.find((c) => c.currentRisk === "medium" && c.status !== "accepted") ??
      ordered[0] ??
      null;
    if (next) {
      set({ selectedClauseId: next.id });
      return next.id;
    }
    return null;
  },

  setViewMode: (viewMode) => set({ viewMode }),

  toggleTheme: () =>
    set((s) => ({
      theme: s.theme === "light" ? "dark" : "light",
    })),

  applySliderStop: ({ clauseId, controlKey, stopIndex, rewrittenText, riskDelta, summary }) => {
    set((state) => {
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause) return state;

      const prevDraft = state.drafts[clauseId] ?? emptyDraft();
      const isOriginal = rewrittenText.trim() === clause.originalText.trim();
      const nextDraft: ClauseDraftState = {
        ...prevDraft,
        baseDraftText: isOriginal ? null : rewrittenText,
        baseDraftDelta: isOriginal ? 0 : riskDelta,
        baseSummary: isOriginal ? undefined : summary,
        sliderStops: { ...prevDraft.sliderStops, [controlKey]: stopIndex },
      };

      const materialized = materializeClause(clause.originalText, clause.baseScore, nextDraft);
      const changed = materialized.proposedText.trim() !== clause.originalText.trim();

      return {
        drafts: { ...state.drafts, [clauseId]: nextDraft },
        contract: {
          ...state.contract,
          clauses: state.contract.clauses.map((c) =>
            c.id === clauseId
              ? {
                  ...c,
                  ...materialized,
                  status: changed ? "redlined" : "unreviewed",
                }
              : c,
          ),
        },
      };
    });
  },

  applyPositionChoice: ({ clauseId, controlKey, optionId, rewrittenText, riskDelta, summary }) => {
    set((state) => {
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause) return state;

      const prevDraft = state.drafts[clauseId] ?? emptyDraft();
      const isOriginal = rewrittenText.trim() === clause.originalText.trim();
      const nextDraft: ClauseDraftState = {
        ...prevDraft,
        baseDraftText: isOriginal ? null : rewrittenText,
        baseDraftDelta: isOriginal ? 0 : riskDelta,
        baseSummary: isOriginal ? undefined : summary,
        selectedPositions: { ...prevDraft.selectedPositions, [controlKey]: optionId },
      };

      const materialized = materializeClause(clause.originalText, clause.baseScore, nextDraft);
      const changed = materialized.proposedText.trim() !== clause.originalText.trim();

      return {
        drafts: { ...state.drafts, [clauseId]: nextDraft },
        contract: {
          ...state.contract,
          clauses: state.contract.clauses.map((c) =>
            c.id === clauseId
              ? {
                  ...c,
                  ...materialized,
                  status: changed ? "redlined" : "unreviewed",
                }
              : c,
          ),
        },
      };
    });
  },

  toggleSafeguard: ({ clauseId, safeguardKey, enabled, appendText, riskDelta, summary }) => {
    set((state) => {
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause) return state;

      const prevDraft = state.drafts[clauseId] ?? emptyDraft();
      const nextSafeguards = { ...prevDraft.safeguards };
      if (enabled) {
        nextSafeguards[safeguardKey] = { text: appendText, delta: riskDelta, summary };
      } else {
        delete nextSafeguards[safeguardKey];
      }

      const nextDraft: ClauseDraftState = {
        ...prevDraft,
        safeguards: nextSafeguards,
      };

      const materialized = materializeClause(clause.originalText, clause.baseScore, nextDraft);
      const changed = materialized.proposedText.trim() !== clause.originalText.trim();

      return {
        drafts: { ...state.drafts, [clauseId]: nextDraft },
        contract: {
          ...state.contract,
          clauses: state.contract.clauses.map((c) =>
            c.id === clauseId
              ? {
                  ...c,
                  ...materialized,
                  status: changed ? "redlined" : "unreviewed",
                }
              : c,
          ),
        },
      };
    });
  },

  applyBulkPatches: (patches) => {
    set((state) => {
      const nextDrafts = { ...state.drafts };
      const byId = new Map(patches.map((p) => [p.clauseId, p]));

      const nextClauses = state.contract.clauses.map((clause) => {
        const patch = byId.get(clause.id);
        if (!patch) return clause;

        const prevDraft = nextDrafts[clause.id] ?? emptyDraft();
        const nextDraft: ClauseDraftState = {
          ...prevDraft,
          baseDraftText: patch.rewrittenText,
          baseDraftDelta: patch.riskDelta,
          baseSummary: patch.changeSummary,
        };
        nextDrafts[clause.id] = nextDraft;

        const materialized = materializeClause(clause.originalText, clause.baseScore, nextDraft);
        return {
          ...clause,
          ...materialized,
          status: "redlined" as const,
        };
      });

      return {
        drafts: nextDrafts,
        contract: {
          ...state.contract,
          clauses: nextClauses,
        },
      };
    });
  },

  acceptClause: (clauseId) => {
    set((state) => ({
      contract: {
        ...state.contract,
        clauses: state.contract.clauses.map((c) =>
          c.id === clauseId ? { ...c, status: "accepted" } : c,
        ),
      },
    }));
  },

  revertClause: (clauseId) => {
    set((state) => {
      const nextDrafts = { ...state.drafts };
      delete nextDrafts[clauseId];
      return {
        drafts: nextDrafts,
        contract: {
          ...state.contract,
          clauses: state.contract.clauses.map((c) =>
            c.id === clauseId
              ? {
                  ...c,
                  proposedText: c.originalText,
                  currentRisk: c.baseRisk,
                  currentScore: c.baseScore,
                  changeSummary: undefined,
                  status: "unreviewed",
                }
              : c,
          ),
        },
      };
    });
  },

  revertAllClauses: () => {
    set((state) => ({
      drafts: {},
      contract: {
        ...state.contract,
        clauses: state.contract.clauses.map((c) => ({
          ...c,
          proposedText: c.originalText,
          currentRisk: c.baseRisk,
          currentScore: c.baseScore,
          changeSummary: undefined,
          status: "unreviewed",
        })),
      },
    }));
  },

  startBenchStream: (heading) => {
    const nextId = get().requestCounter + 1;
    set({
      requestCounter: nextId,
      benchHeading: heading,
      benchResponse: "",
      benchStreaming: true,
      benchError: null,
    });
    return nextId;
  },

  appendBenchChunk: (requestId, chunk) => {
    set((state) => {
      if (state.requestCounter !== requestId) return state;
      return { benchResponse: state.benchResponse + chunk };
    });
  },

  finishBenchStream: (requestId, cacheKey) => {
    set((state) => {
      if (state.requestCounter !== requestId) return state;
      const nextCache =
        cacheKey && state.benchResponse.trim().length > 20
          ? { ...state.benchCache, [cacheKey]: state.benchResponse }
          : state.benchCache;
      return {
        benchStreaming: false,
        benchCache: nextCache,
      };
    });
  },

  failBenchStream: (requestId, error) => {
    set((state) => {
      if (state.requestCounter !== requestId) return state;
      return {
        benchStreaming: false,
        benchError: error,
      };
    });
  },

  setBenchFromCache: (heading, response) => {
    set((state) => ({
      requestCounter: state.requestCounter + 1,
      benchHeading: heading,
      benchResponse: response,
      benchStreaming: false,
      benchError: null,
    }));
  },
}));
