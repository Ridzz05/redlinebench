"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { diffWords, formatDiffMarkdown } from "@/lib/diff";
import { buildRedlineDocxBlob } from "@/lib/docx-export";
import { useContractStore, type ViewMode } from "@/store/use-contract-store";

interface ContractSheetProps {
  onSelectClause: (clauseId: string) => void;
}

export function ContractSheet({ onSelectClause }: ContractSheetProps) {
  const contract = useContractStore((s) => s.contract);
  const selectedClauseId = useContractStore((s) => s.selectedClauseId);
  const lastEditedClauseId = useContractStore((s) => s.lastEditedClauseId);
  const lastEditedTick = useContractStore((s) => s.lastEditedTick);
  const viewMode = useContractStore((s) => s.viewMode);
  const setViewMode = useContractStore((s) => s.setViewMode);
  const revertAllClauses = useContractStore((s) => s.revertAllClauses);

  const [copiedMode, setCopiedMode] = useState<"diff" | "clean" | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const clauseRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!lastEditedClauseId || lastEditedTick === 0) return;
    const el = clauseRefs.current[lastEditedClauseId];
    if (!el) return;
    el.classList.remove("is-pulsing");
    void el.offsetWidth;
    el.classList.add("is-pulsing");
    const timer = window.setTimeout(() => el.classList.remove("is-pulsing"), 600);
    return () => window.clearTimeout(timer);
  }, [lastEditedClauseId, lastEditedTick]);

  const stats = useMemo(() => {
    const edited = contract.clauses.filter(
      (c) => c.proposedText.trim() !== c.originalText.trim(),
    ).length;
    const highRemaining = contract.clauses.filter(
      (c) => c.currentRisk === "high" && c.status !== "accepted",
    ).length;
    return { edited, highRemaining, total: contract.clauses.length };
  }, [contract.clauses]);

  const buildExportMarkdown = (kind: "diff" | "clean") => {
    const sections = contract.clauses.map((c) => {
      const body =
        kind === "diff"
          ? formatDiffMarkdown(c.originalText, c.proposedText)
          : c.proposedText;
      return `### ${c.number} ${c.title}\n\n${body}`;
    });
    return `# ${contract.title}\n_${contract.parties} · ${contract.jurisdiction}_\n\n${sections.join("\n\n")}`;
  };

  const handleCopy = async (kind: "diff" | "clean") => {
    const output = buildExportMarkdown(kind);
    try {
      await navigator.clipboard.writeText(output);
      setCopiedMode(kind);
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = () => {
    const output = buildExportMarkdown("diff");
    const blob = new Blob([output], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${contract.id}-redline.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDocx = async () => {
    if (exportingDocx) return;
    setExportingDocx(true);
    try {
      const blob = await buildRedlineDocxBlob(contract);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${contract.id}-redline.docx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingDocx(false);
    }
  };

  return (
    <section className="rb-doc-pane" aria-label="Live Contract Document">
      <div className="rb-doc-scroll">
        <article className="rb-sheet">
          <header className="rb-sheet-head">
            <div>
              <p className="rb-sheet-kicker">{contract.category}</p>
              <h1 className="rb-sheet-title">{contract.title}</h1>
              <p className="rb-sheet-meta">
                {contract.parties} · {contract.jurisdiction}
              </p>
            </div>

            <div className="rb-segmented" role="tablist" aria-label="Document view mode">
              {(
                [
                  { id: "diff", label: "Redline" },
                  { id: "clean", label: "Clean" },
                  { id: "original", label: "Original" },
                ] as Array<{ id: ViewMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === tab.id}
                  className={`rb-seg-btn ${viewMode === tab.id ? "is-active" : ""}`}
                  onClick={() => setViewMode(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </header>

          <div className="rb-clause-list">
            {contract.clauses.map((clause) => {
              const isSelected = clause.id === selectedClauseId;
              const isEdited =
                clause.proposedText.trim() !== clause.originalText.trim();
              const tokens =
                viewMode === "diff" && isEdited
                  ? diffWords(clause.originalText, clause.proposedText)
                  : null;

              return (
                <button
                  key={clause.id}
                  ref={(node) => {
                    clauseRefs.current[clause.id] = node;
                  }}
                  type="button"
                  aria-pressed={isSelected}
                  className={`rb-clause-item rb-clause-item--${clause.currentRisk} ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() => onSelectClause(clause.id)}
                >
                  <div className="rb-clause-top">
                    <div className="rb-clause-heading">
                      <span className="rb-mono rb-clause-num">§{clause.number}</span>
                      <span className="rb-clause-title">{clause.title}</span>
                    </div>

                    <div className="rb-clause-badges">
                      {clause.status === "accepted" ? (
                        <span className="rb-pill rb-pill--low">Locked In</span>
                      ) : isEdited ? (
                        <span className="rb-pill rb-pill--edited">Redlined</span>
                      ) : null}
                      <span className={`rb-pill rb-pill--${clause.currentRisk}`}>
                        {clause.currentRisk === "high"
                          ? "High Risk"
                          : clause.currentRisk === "medium"
                            ? "Watch"
                            : "Fair"}
                      </span>
                    </div>
                  </div>

                  <p className="rb-clause-prose">
                    {viewMode === "original" ? (
                      clause.originalText
                    ) : viewMode === "clean" || !tokens ? (
                      clause.proposedText
                    ) : (
                      tokens.map((token, idx) => {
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
                    )}
                  </p>

                  <div
                    className={`rb-clause-foot ${
                      isEdited ? "rb-clause-foot--edited" : ""
                    }`}
                  >
                    <span>
                      {isEdited && clause.changeSummary
                        ? `Staged: ${clause.changeSummary}`
                        : clause.trapSummary}
                    </span>
                    <span className="rb-mono">{clause.currentScore}/100</span>
                  </div>
                </button>
              );
            })}
          </div>
        </article>
      </div>

      <footer className="rb-doc-footer">
        <div className="rb-doc-stats">
          <span>
            <strong className="rb-mono">{stats.edited}</strong> of{" "}
            <span className="rb-mono">{stats.total}</span> clauses redlined
          </span>
          <span>·</span>
          <span>
            <strong className="rb-mono">{stats.highRemaining}</strong> high-risk remaining
          </span>
        </div>

        <div className="rb-doc-footer-actions">
          <button
            type="button"
            className="rb-btn rb-btn--secondary rb-btn--sm"
            onClick={() => handleCopy("diff")}
          >
            {copiedMode === "diff" ? "Copied Diff" : "Copy Redline MD"}
          </button>
          <button
            type="button"
            className="rb-btn rb-btn--secondary rb-btn--sm"
            onClick={() => handleCopy("clean")}
          >
            {copiedMode === "clean" ? "Copied Clean" : "Copy Clean Draft"}
          </button>
          <button
            type="button"
            className="rb-btn rb-btn--primary rb-btn--sm"
            disabled={exportingDocx}
            onClick={handleDownloadDocx}
            title="Export Word document (.docx) with native Microsoft Word Track Changes"
          >
            {exportingDocx ? "Building .docx…" : "Download .docx"}
          </button>
          <button
            type="button"
            className="rb-btn rb-btn--secondary rb-btn--sm"
            onClick={handleDownload}
          >
            Download .md
          </button>
          <button
            type="button"
            className="rb-btn rb-btn--secondary rb-btn--sm"
            onClick={() => window.print()}
          >
            Print / PDF
          </button>
          <button
            type="button"
            className="rb-btn rb-btn--ghost rb-btn--sm"
            disabled={stats.edited === 0}
            onClick={revertAllClauses}
          >
            Reset All
          </button>
        </div>
      </footer>
    </section>
  );
}
