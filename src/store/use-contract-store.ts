import { create } from "zustand";
import {
  SAMPLE_CONTRACTS,
  riskFromScore,
  type ClauseStatus,
  type ContractDocument,
  type RiskLevel,
} from "@/lib/contracts";

export type ViewMode = "diff" | "clean" | "original";
export type WorkspaceMode = "document" | "board";
export type ThemeMode = "light" | "dark";
export type NegotiationPerspective = "primary" | "counterparty";

interface SafeguardEntry {
  text: string;
  delta: number;
  summary: string;
}

export interface ClauseDraftState {
  /** Text chosen by a slider or position selector (falls back to originalText). */
  baseDraftText: string | null;
  baseDraftDelta: number;
  baseSummary?: string;
  /** Optional additive clauses toggled via SafeguardToggle switches. */
  safeguards: Record<string, SafeguardEntry>;
  /** Tracks active UI selections so controls stay synced when re-rendering. */
  sliderStops: Record<string, number>;
  selectedPositions: Record<string, string>;
  /** Tracks multi-lever component parameters (PaymentTermsBuilder, RestrictionMatrix). */
  compositeParams?: Record<string, Record<string, number>>;
}

export interface ToastMessage {
  id: number;
  message: string;
  canUndo: boolean;
}

interface UndoSnapshot {
  contract: ContractDocument;
  drafts: Record<string, ClauseDraftState>;
}

interface PersistedPayload {
  drafts: Record<string, ClauseDraftState>;
  statuses: Record<string, ClauseStatus>;
  order: string[];
}

const STORAGE_PREFIX = "redlinebench:v1:";

function emptyDraft(): ClauseDraftState {
  return {
    baseDraftText: null,
    baseDraftDelta: 0,
    safeguards: {},
    sliderStops: {},
    selectedPositions: {},
    compositeParams: {},
  };
}

function cloneDrafts(
  drafts: Record<string, ClauseDraftState>,
): Record<string, ClauseDraftState> {
  const out: Record<string, ClauseDraftState> = {};
  for (const [k, d] of Object.entries(drafts)) {
    const compCopy: Record<string, Record<string, number>> = {};
    if (d.compositeParams) {
      for (const [ck, cv] of Object.entries(d.compositeParams)) {
        compCopy[ck] = { ...cv };
      }
    }
    out[k] = {
      ...d,
      safeguards: { ...d.safeguards },
      sliderStops: { ...d.sliderStops },
      selectedPositions: { ...d.selectedPositions },
      compositeParams: compCopy,
    };
  }
  return out;
}

function clampScore(value: number): number {
  return Math.max(5, Math.min(98, Math.round(value)));
}

function materializeClause(
  originalText: string,
  baseScore: number,
  draft: ClauseDraftState,
): {
  proposedText: string;
  currentScore: number;
  currentRisk: RiskLevel;
  changeSummary?: string;
} {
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

function saveToStorage(contract: ContractDocument, drafts: Record<string, ClauseDraftState>) {
  if (typeof window === "undefined") return;
  try {
    const statuses: Record<string, ClauseStatus> = {};
    for (const c of contract.clauses) statuses[c.id] = c.status;
    const payload: PersistedPayload = {
      drafts,
      statuses,
      order: contract.clauses.map((c) => c.id),
    };
    window.localStorage.setItem(STORAGE_PREFIX + contract.id, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function clearFromStorage(contractId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_PREFIX + contractId);
  } catch {
    // Ignore storage errors
  }
}

function loadFromStorage(
  doc: ContractDocument,
): { contract: ContractDocument; drafts: Record<string, ClauseDraftState> } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + doc.id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedPayload;
    if (!parsed || typeof parsed !== "object") return null;

    const drafts = parsed.drafts ?? {};
    const statuses = parsed.statuses ?? {};
    const validStatuses = new Set<ClauseStatus>(["unreviewed", "redlined", "accepted"]);

    const hydratedClauses = doc.clauses.map((clause) => {
      const draft = drafts[clause.id];
      const savedStatus = statuses[clause.id];
      const status: ClauseStatus = validStatuses.has(savedStatus)
        ? savedStatus
        : clause.status;

      if (!draft) {
        return { ...clause, status };
      }
      const materialized = materializeClause(clause.originalText, clause.baseScore, draft);
      return {
        ...clause,
        ...materialized,
        status,
      };
    });

    if (Array.isArray(parsed.order) && parsed.order.length === hydratedClauses.length) {
      const byId = new Map(hydratedClauses.map((c) => [c.id, c]));
      const ordered = parsed.order
        .map((id) => byId.get(id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c));
      if (ordered.length === hydratedClauses.length) {
        return {
          contract: { ...doc, clauses: ordered },
          drafts,
        };
      }
    }

    return {
      contract: { ...doc, clauses: hydratedClauses },
      drafts,
    };
  } catch {
    return null;
  }
}

const STATUS_LABELS: Record<ClauseStatus, string> = {
  unreviewed: "Needs Review",
  redlined: "Redlined",
  accepted: "Locked In",
};

export interface ContractStore {
  contract: ContractDocument;
  drafts: Record<string, ClauseDraftState>;
  selectedClauseId: string | null;
  viewMode: ViewMode;
  workspaceMode: WorkspaceMode;
  drawerOpen: boolean;
  theme: ThemeMode;
  perspective: NegotiationPerspective;

  /** Tracks latest mutated clause for tactile visual highlight pulse. */
  lastEditedClauseId: string | null;
  lastEditedTick: number;

  toast: ToastMessage | null;
  undoSnapshot: UndoSnapshot | null;

  benchResponse: string;
  benchStreaming: boolean;
  benchError: string | null;
  benchHeading: string;
  benchCache: Record<string, string>;

  /** Incremented whenever a new bench request starts so stale streams ignore chunks. */
  requestCounter: number;

  selectSampleContract: (contractId: string) => void;
  loadCustomContract: (doc: ContractDocument) => void;
  hydrateCurrentFromStorage: () => void;
  applyScanResults: (
    scans: Array<{ id: string; title?: string; risk: RiskLevel; score: number; trapSummary: string }>,
  ) => void;

  selectClause: (clauseId: string | null) => void;
  selectNextRiskyClause: () => string | null;
  stepClause: (direction: -1 | 1) => string | null;
  setViewMode: (mode: ViewMode) => void;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  setDrawerOpen: (open: boolean) => void;
  toggleTheme: () => void;
  togglePerspective: () => NegotiationPerspective;

  moveClauseToStatus: (clauseId: string, targetStatus: ClauseStatus) => void;
  reorderClause: (
    sourceId: string,
    targetId: string,
    targetStatus?: ClauseStatus,
  ) => void;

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

  applyCompositeDraft: (params: {
    clauseId: string;
    controlKey: string;
    paramsState: Record<string, number>;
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

  undoLastAction: () => void;
  dismissToast: () => void;

  startBenchStream: (heading: string) => number;
  appendBenchChunk: (requestId: number, chunk: string) => void;
  finishBenchStream: (requestId: number, cacheKey?: string) => void;
  failBenchStream: (requestId: number, error: string) => void;
  setBenchFromCache: (heading: string, response: string) => void;
  cacheBenchResponse: (cacheKey: string, response: string) => void;
}

const initialContract = cloneContract(SAMPLE_CONTRACTS[0]);
let toastCounter = 0;

export const useContractStore = create<ContractStore>((set, get) => ({
  contract: initialContract,
  drafts: {},
  selectedClauseId: initialContract.clauses[0]?.id ?? null,
  viewMode: "diff",
  workspaceMode: "document",
  drawerOpen: false,
  theme: "light",
  perspective: "primary",
  lastEditedClauseId: null,
  lastEditedTick: 0,

  toast: null,
  undoSnapshot: null,

  benchResponse: "",
  benchStreaming: false,
  benchError: null,
  benchHeading: initialContract.clauses[0]
    ? `§${initialContract.clauses[0].number} · ${initialContract.clauses[0].title}`
    : "Clause Bench",
  benchCache: {},
  requestCounter: 0,

  selectSampleContract: (contractId) => {
    const found = SAMPLE_CONTRACTS.find((c) => c.id === contractId);
    if (!found) return;
    const fresh = cloneContract(found);
    const restored = loadFromStorage(fresh);
    const nextContract = restored?.contract ?? fresh;
    const nextDrafts = restored?.drafts ?? {};
    const first = nextContract.clauses[0] ?? null;
    set((s) => ({
      contract: nextContract,
      drafts: nextDrafts,
      selectedClauseId: first?.id ?? null,
      drawerOpen: false,
      perspective: "primary",
      lastEditedClauseId: null,
      toast: null,
      undoSnapshot: null,
      benchResponse: "",
      benchStreaming: false,
      benchError: null,
      benchHeading: first ? `§${first.number} · ${first.title}` : nextContract.title,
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
      drawerOpen: false,
      perspective: "primary",
      lastEditedClauseId: null,
      toast: null,
      undoSnapshot: null,
      benchResponse: "",
      benchStreaming: false,
      benchError: null,
      benchHeading: first ? `§${first.number} · ${first.title}` : next.title,
      requestCounter: s.requestCounter + 1,
    }));
  },

  hydrateCurrentFromStorage: () => {
    const current = get().contract;
    const restored = loadFromStorage(current);
    if (!restored) return;
    set({
      contract: restored.contract,
      drafts: restored.drafts,
    });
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

  stepClause: (direction) => {
    const { contract, selectedClauseId } = get();
    const clauses = contract.clauses;
    if (clauses.length === 0) return null;
    const currentIndex = clauses.findIndex((c) => c.id === selectedClauseId);
    const base = currentIndex === -1 ? 0 : currentIndex;
    const nextIndex = (base + direction + clauses.length) % clauses.length;
    const next = clauses[nextIndex];
    if (!next) return null;
    set({ selectedClauseId: next.id });
    return next.id;
  },

  setViewMode: (viewMode) => set({ viewMode }),

  setWorkspaceMode: (workspaceMode) =>
    set({
      workspaceMode,
      drawerOpen: workspaceMode === "board" ? false : false,
    }),

  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

  toggleTheme: () =>
    set((s) => ({
      theme: s.theme === "light" ? "dark" : "light",
    })),

  togglePerspective: () => {
    const state = get();
    const next: NegotiationPerspective =
      state.perspective === "primary" ? "counterparty" : "primary";
    const activeRole =
      next === "primary" ? state.contract.yourRole : state.contract.counterpartyRole;
    set({
      perspective: next,
      toast: {
        id: ++toastCounter,
        message: `Switched perspective — negotiating as ${activeRole}`,
        canUndo: false,
      },
    });
    return next;
  },

  moveClauseToStatus: (clauseId, targetStatus) => {
    set((state) => {
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause || clause.status === targetStatus) return state;

      const undoSnapshot: UndoSnapshot = {
        contract: cloneContract(state.contract),
        drafts: cloneDrafts(state.drafts),
      };

      const nextContract: ContractDocument = {
        ...state.contract,
        clauses: state.contract.clauses.map((c) =>
          c.id === clauseId ? { ...c, status: targetStatus } : c,
        ),
      };

      saveToStorage(nextContract, state.drafts);

      return {
        contract: nextContract,
        undoSnapshot,
        toast: {
          id: ++toastCounter,
          message: `Moved §${clause.number} ${clause.title} to ${STATUS_LABELS[targetStatus]}`,
          canUndo: true,
        },
      };
    });
  },

  reorderClause: (sourceId, targetId, targetStatus) => {
    set((state) => {
      if (sourceId === targetId) return state;
      const list = [...state.contract.clauses];
      const fromIdx = list.findIndex((c) => c.id === sourceId);
      const toIdx = list.findIndex((c) => c.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return state;

      const undoSnapshot: UndoSnapshot = {
        contract: cloneContract(state.contract),
        drafts: cloneDrafts(state.drafts),
      };

      const [moved] = list.splice(fromIdx, 1);
      const nextStatus = targetStatus ?? list[toIdx]?.status ?? moved.status;
      const updated = { ...moved, status: nextStatus };
      const insertAt = list.findIndex((c) => c.id === targetId);
      list.splice(insertAt === -1 ? list.length : insertAt, 0, updated);

      const nextContract: ContractDocument = {
        ...state.contract,
        clauses: list,
      };
      saveToStorage(nextContract, state.drafts);

      const statusChanged = moved.status !== nextStatus;
      return {
        contract: nextContract,
        undoSnapshot,
        toast: statusChanged
          ? {
              id: ++toastCounter,
              message: `Moved §${moved.number} to ${STATUS_LABELS[nextStatus]}`,
              canUndo: true,
            }
          : state.toast,
      };
    });
  },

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
      const nextDrafts = { ...state.drafts, [clauseId]: nextDraft };
      const nextContract: ContractDocument = {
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
      };

      saveToStorage(nextContract, nextDrafts);

      return {
        drafts: nextDrafts,
        contract: nextContract,
        lastEditedClauseId: clauseId,
        lastEditedTick: state.lastEditedTick + 1,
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
      const nextDrafts = { ...state.drafts, [clauseId]: nextDraft };
      const nextContract: ContractDocument = {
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
      };

      saveToStorage(nextContract, nextDrafts);

      return {
        drafts: nextDrafts,
        contract: nextContract,
        lastEditedClauseId: clauseId,
        lastEditedTick: state.lastEditedTick + 1,
      };
    });
  },

  applyCompositeDraft: ({ clauseId, controlKey, paramsState, rewrittenText, riskDelta, summary }) => {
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
        compositeParams: {
          ...(prevDraft.compositeParams ?? {}),
          [controlKey]: { ...paramsState },
        },
      };

      const materialized = materializeClause(clause.originalText, clause.baseScore, nextDraft);
      const changed = materialized.proposedText.trim() !== clause.originalText.trim();
      const nextDrafts = { ...state.drafts, [clauseId]: nextDraft };
      const nextContract: ContractDocument = {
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
      };

      saveToStorage(nextContract, nextDrafts);

      return {
        drafts: nextDrafts,
        contract: nextContract,
        lastEditedClauseId: clauseId,
        lastEditedTick: state.lastEditedTick + 1,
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
      const nextDrafts = { ...state.drafts, [clauseId]: nextDraft };
      const nextContract: ContractDocument = {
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
      };

      saveToStorage(nextContract, nextDrafts);

      return {
        drafts: nextDrafts,
        contract: nextContract,
        lastEditedClauseId: clauseId,
        lastEditedTick: state.lastEditedTick + 1,
      };
    });
  },

  applyBulkPatches: (patches) => {
    set((state) => {
      const undoSnapshot: UndoSnapshot = {
        contract: cloneContract(state.contract),
        drafts: cloneDrafts(state.drafts),
      };
      const nextDrafts = cloneDrafts(state.drafts);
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

      const nextContract = {
        ...state.contract,
        clauses: nextClauses,
      };
      saveToStorage(nextContract, nextDrafts);

      return {
        drafts: nextDrafts,
        contract: nextContract,
        undoSnapshot,
        toast: {
          id: ++toastCounter,
          message: `Applied ${patches.length} redline${patches.length === 1 ? "" : "s"} to draft`,
          canUndo: true,
        },
      };
    });
  },

  acceptClause: (clauseId) => {
    set((state) => {
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause) return state;

      const undoSnapshot: UndoSnapshot = {
        contract: cloneContract(state.contract),
        drafts: cloneDrafts(state.drafts),
      };

      const nextContract: ContractDocument = {
        ...state.contract,
        clauses: state.contract.clauses.map((c) =>
          c.id === clauseId ? { ...c, status: "accepted" } : c,
        ),
      };
      saveToStorage(nextContract, state.drafts);

      return {
        contract: nextContract,
        undoSnapshot,
        toast: {
          id: ++toastCounter,
          message: `Locked in §${clause.number} ${clause.title}`,
          canUndo: true,
        },
      };
    });
  },

  revertClause: (clauseId) => {
    set((state) => {
      const clause = state.contract.clauses.find((c) => c.id === clauseId);
      if (!clause) return state;

      const undoSnapshot: UndoSnapshot = {
        contract: cloneContract(state.contract),
        drafts: cloneDrafts(state.drafts),
      };

      const nextDrafts = cloneDrafts(state.drafts);
      delete nextDrafts[clauseId];
      const nextContract: ContractDocument = {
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
      };
      saveToStorage(nextContract, nextDrafts);

      return {
        drafts: nextDrafts,
        contract: nextContract,
        undoSnapshot,
        toast: {
          id: ++toastCounter,
          message: `Reverted §${clause.number} to original text`,
          canUndo: true,
        },
      };
    });
  },

  revertAllClauses: () => {
    set((state) => {
      const undoSnapshot: UndoSnapshot = {
        contract: cloneContract(state.contract),
        drafts: cloneDrafts(state.drafts),
      };

      const nextContract: ContractDocument = {
        ...state.contract,
        clauses: state.contract.clauses.map((c) => ({
          ...c,
          proposedText: c.originalText,
          currentRisk: c.baseRisk,
          currentScore: c.baseScore,
          changeSummary: undefined,
          status: "unreviewed",
        })),
      };
      clearFromStorage(state.contract.id);

      return {
        drafts: {},
        contract: nextContract,
        undoSnapshot,
        toast: {
          id: ++toastCounter,
          message: "Reset all clauses to original draft",
          canUndo: true,
        },
      };
    });
  },

  undoLastAction: () => {
    set((state) => {
      if (!state.undoSnapshot) return state;
      const { contract, drafts } = state.undoSnapshot;
      saveToStorage(contract, drafts);
      return {
        contract,
        drafts,
        undoSnapshot: null,
        toast: {
          id: ++toastCounter,
          message: "Undid last change",
          canUndo: false,
        },
      };
    });
  },

  dismissToast: () => set({ toast: null }),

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

  cacheBenchResponse: (cacheKey, response) => {
    if (!cacheKey || response.trim().length <= 20) return;
    set((state) => ({
      benchCache: { ...state.benchCache, [cacheKey]: response },
    }));
  },
}));
