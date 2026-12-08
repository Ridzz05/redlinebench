"use client";

import React, { useMemo, useState } from "react";
import { z } from "zod";
import {
  defineComponent,
  useIsStreaming,
  useTriggerAction,
} from "@openuidev/react-lang";
import { useContractStore } from "@/store/use-contract-store";

const SliderStopSchema = z.object({
  label: z.string(),
  valueLabel: z.string(),
  riskDelta: z.number(),
  rewrittenText: z.string(),
  summary: z.string(),
});

const PositionOptionSchema = z.object({
  id: z.string(),
  title: z.string(),
  badge: z.string(),
  riskDelta: z.number(),
  rewrittenText: z.string(),
  rationale: z.string(),
});

const BulkPatchSchema = z.object({
  clauseId: z.string(),
  clauseLabel: z.string(),
  severity: z.enum(["high", "medium", "low"]),
  changeSummary: z.string(),
  rewrittenText: z.string(),
  riskDelta: z.number(),
});

export const ClauseDiagnosis = defineComponent({
  name: "ClauseDiagnosis",
  description:
    "Diagnoses a single contract clause: risk severity, plain-English meaning, hidden trap, and market benchmark.",
  props: z.object({
    clauseId: z.string(),
    risk: z.enum(["high", "medium", "low"]),
    headline: z.string(),
    plainEnglish: z.string(),
    trapDetail: z.string(),
    marketBenchmark: z.string(),
  }),
  component: function ClauseDiagnosisComponent({ props, bindSource }) {
    const clause = useContractStore((s) =>
      s.contract.clauses.find((c) => c.id === props.clauseId),
    );
    const liveRisk = clause?.currentRisk ?? props.risk ?? "medium";
    const liveScore = clause?.currentScore;
    const baseScore = clause?.baseScore;
    const delta =
      typeof liveScore === "number" && typeof baseScore === "number"
        ? liveScore - baseScore
        : 0;

    return (
      <section {...bindSource?.()} className="rb-card rb-diagnosis">
        <div className="rb-diagnosis-top">
          <span {...bindSource?.("risk")} className={`rb-pill rb-pill--${liveRisk}`}>
            {liveRisk === "high"
              ? "High Risk"
              : liveRisk === "medium"
                ? "Watch Clause"
                : "Balanced"}
          </span>
          {typeof liveScore === "number" && (
            <span className="rb-mono rb-score-chip">
              Score {liveScore}/100
              {delta > 0 && <strong className="rb-delta-pos"> +{delta}</strong>}
            </span>
          )}
        </div>
        {props.headline && (
          <h3 {...bindSource?.("headline")} className="rb-card-heading">
            {props.headline}
          </h3>
        )}
        {props.plainEnglish && (
          <p {...bindSource?.("plainEnglish")} className="rb-body-text">
            {props.plainEnglish}
          </p>
        )}
        <div className="rb-diagnosis-grid">
          {props.trapDetail && (
            <div {...bindSource?.("trapDetail")} className="rb-meta-box rb-meta-box--trap">
              <span className="rb-meta-label">What bites you</span>
              <p className="rb-meta-text">{props.trapDetail}</p>
            </div>
          )}
          {props.marketBenchmark && (
            <div {...bindSource?.("marketBenchmark")} className="rb-meta-box rb-meta-box--market">
              <span className="rb-meta-label">Market standard</span>
              <p className="rb-meta-text">{props.marketBenchmark}</p>
            </div>
          )}
        </div>
      </section>
    );
  },
});

export const RedlineSlider = defineComponent({
  name: "RedlineSlider",
  description:
    "Interactive stepped negotiation lever (e.g. Liability Cap, Payment Terms, Notice Period). Dragging or clicking any stop immediately rewrites the live contract clause.",
  props: z.object({
    clauseId: z.string(),
    label: z.string(),
    currentStopIndex: z.number(),
    stops: z.array(SliderStopSchema),
  }),
  component: function RedlineSliderComponent({ props, statementId, bindSource }) {
    const isStreaming = useIsStreaming();
    const controlKey = statementId ?? props.label ?? "slider";
    const applySliderStop = useContractStore((s) => s.applySliderStop);
    const savedIndex = useContractStore(
      (s) => s.drafts[props.clauseId]?.sliderStops[controlKey],
    );

    const stops = useMemo(
      () =>
        Array.isArray(props.stops)
          ? props.stops.filter((s) => s && typeof s.label === "string")
          : [],
      [props.stops],
    );

    const fallbackIdx = Math.max(
      0,
      Math.min(stops.length - 1, Math.round(props.currentStopIndex ?? 0)),
    );
    const activeIdx =
      typeof savedIndex === "number" && savedIndex >= 0 && savedIndex < stops.length
        ? savedIndex
        : fallbackIdx;

    const activeStop = stops[activeIdx];

    const handleSelectStop = (idx: number) => {
      const stop = stops[idx];
      if (!stop || !stop.rewrittenText) return;
      applySliderStop({
        clauseId: props.clauseId,
        controlKey,
        stopIndex: idx,
        rewrittenText: stop.rewrittenText,
        riskDelta: typeof stop.riskDelta === "number" ? stop.riskDelta : 0,
        summary: stop.summary || `${props.label}: ${stop.valueLabel}`,
      });
    };

    if (stops.length === 0) {
      return (
        <section {...bindSource?.()} className="rb-card rb-control-loading">
          <span className="rb-meta-label">{props.label || "Negotiation lever"}</span>
          <p className="rb-muted-text">Preparing options…</p>
        </section>
      );
    }

    return (
      <section {...bindSource?.()} className="rb-card rb-slider-card">
        <div className="rb-control-header">
          <span {...bindSource?.("label")} className="rb-control-label">{props.label}</span>
          {activeStop && (
            <span className="rb-mono rb-slider-value">
              {activeStop.valueLabel}
              {activeStop.riskDelta > 0 && (
                <span className="rb-delta-pos"> +{activeStop.riskDelta}</span>
              )}
            </span>
          )}
        </div>

        <input
          id={`slider-${props.clauseId}-${controlKey}`}
          name={`slider-${props.clauseId}-${controlKey}`}
          type="range"
          className="rb-range-input"
          min={0}
          max={Math.max(0, stops.length - 1)}
          step={1}
          value={activeIdx}
          disabled={isStreaming && stops.some((s) => !s.rewrittenText)}
          aria-label={props.label}
          onChange={(e) => handleSelectStop(Number(e.target.value))}
        />

        <div
          className="rb-slider-stops"
          style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}
        >
          {stops.map((stop, idx) => {
            const isSelected = idx === activeIdx;
            const ready = Boolean(stop.rewrittenText);
            return (
              <button
                key={`${stop.label}-${idx}`}
                type="button"
                disabled={!ready}
                className={`rb-stop-btn ${isSelected ? "is-active" : ""}`}
                onClick={() => handleSelectStop(idx)}
              >
                <span className="rb-stop-title">{stop.label}</span>
                <span className="rb-mono rb-stop-val">{stop.valueLabel}</span>
              </button>
            );
          })}
        </div>

        {activeStop?.summary && (
          <p className="rb-control-footnote">{activeStop.summary}</p>
        )}
      </section>
    );
  },
});

export const PositionSelector = defineComponent({
  name: "PositionSelector",
  description:
    "Selectable legal position cards for a clause (e.g. Original vs Market Fair vs Protective). Clicking a card immediately updates the live redline diff.",
  props: z.object({
    clauseId: z.string(),
    label: z.string(),
    defaultOptionId: z.string(),
    options: z.array(PositionOptionSchema),
  }),
  component: function PositionSelectorComponent({ props, statementId, bindSource }) {
    const controlKey = statementId ?? props.label ?? "position";
    const applyPositionChoice = useContractStore((s) => s.applyPositionChoice);
    const savedId = useContractStore(
      (s) => s.drafts[props.clauseId]?.selectedPositions[controlKey],
    );

    const options = useMemo(
      () =>
        Array.isArray(props.options)
          ? props.options.filter((o) => o && typeof o.title === "string")
          : [],
      [props.options],
    );

    const activeId = savedId ?? props.defaultOptionId ?? options[0]?.id;

    return (
      <section {...bindSource?.()} className="rb-card rb-positions-card">
        <div className="rb-control-header">
          <span {...bindSource?.("label")} className="rb-control-label">{props.label}</span>
          <span className="rb-hint-tag">Click to rewrite live</span>
        </div>
        <div className="rb-positions-list">
          {options.map((opt, idx) => {
            const isSelected = opt.id === activeId;
            const ready = Boolean(opt.rewrittenText);
            return (
              <button
                key={opt.id || idx}
                type="button"
                disabled={!ready}
                className={`rb-position-btn ${isSelected ? "is-selected" : ""}`}
                onClick={() => {
                  if (!ready) return;
                  applyPositionChoice({
                    clauseId: props.clauseId,
                    controlKey,
                    optionId: opt.id,
                    rewrittenText: opt.rewrittenText,
                    riskDelta: typeof opt.riskDelta === "number" ? opt.riskDelta : 0,
                    summary: opt.title,
                  });
                }}
              >
                <div className="rb-position-top">
                  <span className="rb-position-title">{opt.title}</span>
                  <span className="rb-position-badges">
                    {opt.badge && <span className="rb-mini-badge">{opt.badge}</span>}
                    {typeof opt.riskDelta === "number" && opt.riskDelta > 0 && (
                      <span className="rb-mono rb-delta-pos">+{opt.riskDelta}</span>
                    )}
                  </span>
                </div>
                {opt.rationale && <p className="rb-position-rationale">{opt.rationale}</p>}
              </button>
            );
          })}
        </div>
      </section>
    );
  },
});

export const SafeguardToggle = defineComponent({
  name: "SafeguardToggle",
  description:
    "Boolean toggle switch that appends a specific protective sentence to the live clause without overriding slider or position choices.",
  props: z.object({
    clauseId: z.string(),
    label: z.string(),
    description: z.string(),
    appendText: z.string(),
    riskDelta: z.number(),
    summary: z.string(),
  }),
  component: function SafeguardToggleComponent({ props, statementId, bindSource }) {
    const safeguardKey = statementId ?? props.label ?? "safeguard";
    const toggleSafeguard = useContractStore((s) => s.toggleSafeguard);
    const isEnabled = useContractStore((s) =>
      Boolean(s.drafts[props.clauseId]?.safeguards[safeguardKey]),
    );

    const ready = Boolean(props.appendText);

    return (
      <section {...bindSource?.()} className={`rb-card rb-toggle-card ${isEnabled ? "is-on" : ""}`}>
        <div className="rb-toggle-copy">
          <div className="rb-toggle-title-row">
            <span {...bindSource?.("label")} className="rb-toggle-title">{props.label}</span>
            {typeof props.riskDelta === "number" && props.riskDelta > 0 && (
              <span className="rb-mono rb-delta-pos">+{props.riskDelta}</span>
            )}
          </div>
          {props.description && <p className="rb-toggle-desc">{props.description}</p>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          aria-label={props.label}
          disabled={!ready}
          className={`rb-switch ${isEnabled ? "is-on" : ""}`}
          onClick={() => {
            if (!ready) return;
            toggleSafeguard({
              clauseId: props.clauseId,
              safeguardKey,
              enabled: !isEnabled,
              appendText: props.appendText,
              riskDelta: typeof props.riskDelta === "number" ? props.riskDelta : 8,
              summary: props.summary || props.label,
            });
          }}
        >
          <span className="rb-switch-thumb" />
        </button>
      </section>
    );
  },
});

export const BulkRedlinePlan = defineComponent({
  name: "BulkRedlinePlan",
  description:
    "Multi-clause negotiation triage board for a global goal across the whole contract, with per-clause Apply and Apply All buttons.",
  props: z.object({
    strategyTitle: z.string(),
    summary: z.string(),
    patches: z.array(BulkPatchSchema),
  }),
  component: function BulkRedlinePlanComponent({ props, bindSource }) {
    const applyBulkPatches = useContractStore((s) => s.applyBulkPatches);
    const selectClause = useContractStore((s) => s.selectClause);
    const clauses = useContractStore((s) => s.contract.clauses);
    const triggerAction = useTriggerAction();
    const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});

    const patches = useMemo(
      () =>
        Array.isArray(props.patches)
          ? props.patches.filter((p) => p && p.clauseId && p.clauseLabel)
          : [],
      [props.patches],
    );

    const readyPatches = patches.filter((p) => Boolean(p.rewrittenText));

    const handleApplyAll = () => {
      if (readyPatches.length === 0) return;
      applyBulkPatches(readyPatches);
      const next: Record<string, boolean> = {};
      for (const p of readyPatches) next[p.clauseId] = true;
      setAppliedIds(next);
    };

    const handleApplyOne = (patch: z.infer<typeof BulkPatchSchema>) => {
      if (!patch.rewrittenText) return;
      applyBulkPatches([patch]);
      selectClause(patch.clauseId);
      setAppliedIds((prev) => ({ ...prev, [patch.clauseId]: true }));
    };

    return (
      <section {...bindSource?.()} className="rb-card rb-bulk-card">
        <div className="rb-bulk-header">
          <div>
            <h3 {...bindSource?.("strategyTitle")} className="rb-card-heading">
              {props.strategyTitle}
            </h3>
            {props.summary && <p className="rb-body-text">{props.summary}</p>}
          </div>
          <button
            type="button"
            className="rb-btn rb-btn--primary"
            disabled={readyPatches.length === 0}
            onClick={handleApplyAll}
          >
            Apply All ({readyPatches.length})
          </button>
        </div>

        <div className="rb-bulk-list">
          {patches.map((patch, idx) => {
            const matched = clauses.find((c) => c.id === patch.clauseId);
            const isApplied = Boolean(appliedIds[patch.clauseId]) || matched?.status === "redlined";
            return (
              <div key={`${patch.clauseId}-${idx}`} className="rb-bulk-row">
                <div className="rb-bulk-row-top">
                  <span className="rb-bulk-label">{patch.clauseLabel}</span>
                  <span className={`rb-pill rb-pill--${patch.severity}`}>
                    {patch.severity}
                  </span>
                </div>
                {patch.changeSummary && (
                  <p className="rb-bulk-summary">{patch.changeSummary}</p>
                )}
                <div className="rb-bulk-actions">
                  <button
                    type="button"
                    className={`rb-btn rb-btn--sm ${isApplied ? "rb-btn--applied" : "rb-btn--secondary"}`}
                    disabled={!patch.rewrittenText}
                    onClick={() => handleApplyOne(patch)}
                  >
                    {isApplied ? "Applied to Draft" : `Apply (+${patch.riskDelta || 0})`}
                  </button>
                  <button
                    type="button"
                    className="rb-btn rb-btn--ghost rb-btn--sm"
                    onClick={() => {
                      selectClause(patch.clauseId);
                      triggerAction("Inspect clause", undefined, {
                        steps: [
                          {
                            type: "custom_action",
                            name: "InspectClause",
                            params: { clauseId: patch.clauseId },
                          },
                        ],
                      });
                    }}
                  >
                    Fine-tune Clause
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  },
});

export const CounterOfferCard = defineComponent({
  name: "CounterOfferCard",
  description:
    "Ready-to-send negotiation counter-offer email drafted from the user's actual staged redlines, with Copy and Open in Mail buttons.",
  props: z.object({
    subject: z.string(),
    toneLabel: z.string(),
    greeting: z.string(),
    intro: z.string(),
    bulletPoints: z.array(z.string()),
    closing: z.string(),
  }),
  component: function CounterOfferCardComponent({ props, bindSource }) {
    const [copied, setCopied] = useState(false);

    const bullets = Array.isArray(props.bulletPoints)
      ? props.bulletPoints.filter((b) => typeof b === "string" && b.trim())
      : [];

    const fullEmail = [
      `Subject: ${props.subject || ""}`,
      "",
      props.greeting || "",
      "",
      props.intro || "",
      "",
      ...bullets.map((b) => `- ${b}`),
      "",
      props.closing || "",
    ].join("\n");

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(fullEmail);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Clipboard unavailable in restricted iframe
      }
    };

    const mailtoHref = `mailto:?subject=${encodeURIComponent(props.subject || "Contract Redlines")}&body=${encodeURIComponent(
      [
        props.greeting || "",
        "",
        props.intro || "",
        "",
        ...bullets.map((b) => `- ${b}`),
        "",
        props.closing || "",
      ].join("\n"),
    )}`;

    return (
      <section {...bindSource?.()} className="rb-card rb-email-card">
        <div className="rb-control-header">
          <span className="rb-control-label">Counter-Offer Email</span>
          {props.toneLabel && <span className="rb-mini-badge">{props.toneLabel}</span>}
        </div>
        <div {...bindSource?.("subject")} className="rb-email-subject">
          <span className="rb-meta-label">Subject</span>
          <strong>{props.subject}</strong>
        </div>
        <div className="rb-email-body">
          {props.greeting && <p>{props.greeting}</p>}
          {props.intro && <p>{props.intro}</p>}
          {bullets.length > 0 && (
            <ul className="rb-email-bullets">
              {bullets.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          )}
          {props.closing && <p>{props.closing}</p>}
        </div>
        <div className="rb-email-actions">
          <button type="button" className="rb-btn rb-btn--primary" onClick={handleCopy}>
            {copied ? "Copied to Clipboard" : "Copy Email"}
          </button>
          <a className="rb-btn rb-btn--secondary" href={mailtoHref}>
            Open in Mail
          </a>
        </div>
      </section>
    );
  },
});

export const ClauseActionBar = defineComponent({
  name: "ClauseActionBar",
  description:
    "Workflow action strip at the bottom of a clause view to Lock In redline, Revert to original, or advance to the next risky clause.",
  props: z.object({
    clauseId: z.string(),
    acceptLabel: z.string().optional(),
    nextLabel: z.string().optional(),
  }),
  component: function ClauseActionBarComponent({ props, bindSource }) {
    const clause = useContractStore((s) =>
      s.contract.clauses.find((c) => c.id === props.clauseId),
    );
    const acceptClause = useContractStore((s) => s.acceptClause);
    const revertClause = useContractStore((s) => s.revertClause);
    const triggerAction = useTriggerAction();

    const isModified =
      clause && clause.proposedText.trim() !== clause.originalText.trim();
    const isAccepted = clause?.status === "accepted";

    return (
      <div {...bindSource?.()} className="rb-action-bar">
        <button
          type="button"
          className={`rb-btn ${isAccepted ? "rb-btn--applied" : "rb-btn--primary"}`}
          onClick={() => acceptClause(props.clauseId)}
        >
          {isAccepted ? "Locked In" : props.acceptLabel || "Lock In Redline"}
        </button>
        <button
          type="button"
          className="rb-btn rb-btn--secondary"
          disabled={!isModified && !isAccepted}
          onClick={() => revertClause(props.clauseId)}
        >
          Revert Original
        </button>
        <button
          type="button"
          className="rb-btn rb-btn--ghost"
          onClick={() =>
            triggerAction("Next risky clause", undefined, {
              steps: [
                {
                  type: "custom_action",
                  name: "NextRiskyClause",
                  params: { fromClauseId: props.clauseId },
                },
              ],
            })
          }
        >
          {props.nextLabel || "Next Risky Clause"}
        </button>
      </div>
    );
  },
});

export const CalloutNote = defineComponent({
  name: "CalloutNote",
  description: "Short negotiation tip or caution callout.",
  props: z.object({
    title: z.string(),
    body: z.string(),
    tone: z.enum(["info", "warning", "success"]).optional(),
  }),
  component: function CalloutNoteComponent({ props, bindSource }) {
    const tone = props.tone ?? "info";
    return (
      <aside {...bindSource?.()} className={`rb-callout rb-callout--${tone}`}>
        <strong {...bindSource?.("title")} className="rb-callout-title">{props.title}</strong>
        <p {...bindSource?.("body")} className="rb-callout-body">{props.body}</p>
      </aside>
    );
  },
});

const BenchChildSchema = z.union([
  ClauseDiagnosis.ref,
  RedlineSlider.ref,
  PositionSelector.ref,
  SafeguardToggle.ref,
  BulkRedlinePlan.ref,
  CounterOfferCard.ref,
  ClauseActionBar.ref,
  CalloutNote.ref,
]);

export const BenchView = defineComponent({
  name: "BenchView",
  description:
    "Root container for the OpenUI Clause Bench inspector. Always use BenchView as the root component.",
  props: z.object({
    children: z.array(BenchChildSchema),
    title: z.string().optional(),
    subtitle: z.string().optional(),
  }),
  component: function BenchViewComponent({ props, renderNode, bindSource }) {
    return (
      <div {...bindSource?.()} className="rb-bench-view">
        {(props.title || props.subtitle) && (
          <header className="rb-bench-intro">
            {props.title && (
              <h2 {...bindSource?.("title")} className="rb-bench-title">
                {props.title}
              </h2>
            )}
            {props.subtitle && (
              <p {...bindSource?.("subtitle")} className="rb-bench-subtitle">
                {props.subtitle}
              </p>
            )}
          </header>
        )}
        <div className="rb-bench-stack">{renderNode(props.children)}</div>
      </div>
    );
  },
});

export const redlineComponents = [
  BenchView,
  ClauseDiagnosis,
  RedlineSlider,
  PositionSelector,
  SafeguardToggle,
  BulkRedlinePlan,
  CounterOfferCard,
  ClauseActionBar,
  CalloutNote,
];
