"use client";

import React, { useMemo, useState } from "react";
import type { ClauseStatus, ContractClause } from "@/lib/contracts";
import { useContractStore } from "@/store/use-contract-store";

interface ClauseBoardProps {
  onOpenClause: (clauseId: string) => void;
}

interface ColumnSpec {
  status: ClauseStatus;
  title: string;
  stageLabel: string;
  emptyText: string;
}

const COLUMNS: ColumnSpec[] = [
  {
    status: "unreviewed",
    title: "Needs Review",
    stageLabel: "Todo",
    emptyText: "Every clause has been triaged. Drag any card back here to revisit.",
  },
  {
    status: "redlined",
    title: "Redlined",
    stageLabel: "Review",
    emptyText: "Drag a clause here to slide open OpenUI controls and rewrite it live.",
  },
  {
    status: "accepted",
    title: "Locked In",
    stageLabel: "Done",
    emptyText: "Drop finalized clauses here to lock them into your counter-offer.",
  },
];

const COLUMN_ORDER: ClauseStatus[] = ["unreviewed", "redlined", "accepted"];

export function ClauseBoard({ onOpenClause }: ClauseBoardProps) {
  const contract = useContractStore((s) => s.contract);
  const selectedClauseId = useContractStore((s) => s.selectedClauseId);
  const drawerOpen = useContractStore((s) => s.drawerOpen);
  const moveClauseToStatus = useContractStore((s) => s.moveClauseToStatus);
  const reorderClause = useContractStore((s) => s.reorderClause);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ClauseStatus | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map: Record<ClauseStatus, ContractClause[]> = {
      unreviewed: [],
      redlined: [],
      accepted: [],
    };
    for (const clause of contract.clauses) {
      map[clause.status].push(clause);
    }
    return map;
  }, [contract.clauses]);

  const handleStatusMove = (clauseId: string, nextStatus: ClauseStatus) => {
    moveClauseToStatus(clauseId, nextStatus);
    if (nextStatus === "redlined") {
      onOpenClause(clauseId);
    }
  };

  const handleColumnDrop = (e: React.DragEvent, targetStatus: ClauseStatus) => {
    e.preventDefault();
    const clauseId = e.dataTransfer.getData("text/plain") || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    setDragOverCardId(null);
    if (!clauseId) return;
    handleStatusMove(clauseId, targetStatus);
  };

  const handleCardDrop = (
    e: React.DragEvent,
    targetClause: ContractClause,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = e.dataTransfer.getData("text/plain") || draggingId;
    setDraggingId(null);
    setDragOverCol(null);
    setDragOverCardId(null);
    if (!sourceId || sourceId === targetClause.id) return;

    const sourceClause = contract.clauses.find((c) => c.id === sourceId);
    const crossedIntoRedlined =
      sourceClause &&
      sourceClause.status !== "redlined" &&
      targetClause.status === "redlined";

    reorderClause(sourceId, targetClause.id, targetClause.status);
    if (crossedIntoRedlined) {
      onOpenClause(sourceId);
    }
  };

  return (
    <section className="rb-board-pane" aria-label="Contract Triage Board">
      <div className="rb-board-header">
        <div>
          <p className="rb-sheet-kicker">{contract.category} · Triage Board</p>
          <h1 className="rb-board-title">{contract.title}</h1>
        </div>
        <p className="rb-board-hint">
          Drag cards between columns or click any clause to slide open the OpenUI Bench.
        </p>
      </div>

      <div className="rb-board-grid">
        {COLUMNS.map((col) => {
          const cards = grouped[col.status];
          const colIdx = COLUMN_ORDER.indexOf(col.status);
          const isOver = dragOverCol === col.status;

          return (
            <div
              key={col.status}
              className={`rb-board-col ${isOver ? "is-drag-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverCol !== col.status) setDragOverCol(col.status);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverCol(null);
                }
              }}
              onDrop={(e) => handleColumnDrop(e, col.status)}
            >
              <div className="rb-board-col-head">
                <div className="rb-board-col-title-wrap">
                  <span className="rb-board-stage">{col.stageLabel}</span>
                  <h2 className="rb-board-col-title">{col.title}</h2>
                </div>
                <span className="rb-mono rb-board-count">{cards.length}</span>
              </div>

              <div className="rb-board-col-body">
                {cards.length === 0 ? (
                  <div className="rb-board-empty">{col.emptyText}</div>
                ) : (
                  cards.map((clause) => {
                    const isSelected = drawerOpen && selectedClauseId === clause.id;
                    const isEdited =
                      clause.proposedText.trim() !== clause.originalText.trim();
                    const delta = clause.currentScore - clause.baseScore;
                    const prevStatus = colIdx > 0 ? COLUMN_ORDER[colIdx - 1] : null;
                    const nextStatus =
                      colIdx < COLUMN_ORDER.length - 1 ? COLUMN_ORDER[colIdx + 1] : null;

                    return (
                      <article
                        key={clause.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", clause.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDraggingId(clause.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                          setDragOverCardId(null);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragOverCardId !== clause.id) {
                            setDragOverCardId(clause.id);
                            setDragOverCol(col.status);
                          }
                        }}
                        onDrop={(e) => handleCardDrop(e, clause)}
                        className={`rb-board-card rb-board-card--${clause.currentRisk} ${
                          isSelected ? "is-selected" : ""
                        } ${draggingId === clause.id ? "is-dragging" : ""} ${
                          dragOverCardId === clause.id && draggingId !== clause.id
                            ? "is-drop-target"
                            : ""
                        }`}
                      >
                        <button
                          type="button"
                          className="rb-board-card-main"
                          onClick={() => onOpenClause(clause.id)}
                        >
                          <div className="rb-board-card-top">
                            <span className="rb-mono rb-clause-num">§{clause.number}</span>
                            <div className="rb-clause-badges">
                              <span className={`rb-pill rb-pill--${clause.currentRisk}`}>
                                {clause.currentRisk === "high"
                                  ? "High Risk"
                                  : clause.currentRisk === "medium"
                                    ? "Watch"
                                    : "Fair"}
                              </span>
                            </div>
                          </div>

                          <h3 className="rb-board-card-title">{clause.title}</h3>

                          <p className="rb-board-card-desc">
                            {isEdited && clause.changeSummary
                              ? clause.changeSummary
                              : clause.trapSummary}
                          </p>

                          <div className="rb-board-card-score-row">
                            <span className="rb-mono rb-board-score">
                              {clause.currentScore}/100
                              {delta > 0 && (
                                <strong className="rb-delta-pos"> +{delta}</strong>
                              )}
                            </span>
                            <span className="rb-board-card-cta">Open Bench</span>
                          </div>
                        </button>

                        <div className="rb-board-card-controls">
                          {prevStatus ? (
                            <button
                              type="button"
                              className="rb-btn rb-btn--ghost rb-btn--xs"
                              aria-label={`Move §${clause.number} to ${
                                COLUMNS.find((c) => c.status === prevStatus)?.title
                              }`}
                              onClick={() => handleStatusMove(clause.id, prevStatus)}
                            >
                              ← {COLUMNS.find((c) => c.status === prevStatus)?.stageLabel}
                            </button>
                          ) : (
                            <span />
                          )}

                          {nextStatus ? (
                            <button
                              type="button"
                              className="rb-btn rb-btn--secondary rb-btn--xs"
                              aria-label={`Move §${clause.number} to ${
                                COLUMNS.find((c) => c.status === nextStatus)?.title
                              }`}
                              onClick={() => handleStatusMove(clause.id, nextStatus)}
                            >
                              {COLUMNS.find((c) => c.status === nextStatus)?.stageLabel} →
                            </button>
                          ) : (
                            <span className="rb-board-done-tag">Ready</span>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
