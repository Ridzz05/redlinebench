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

const PaymentNetOptionSchema = z.object({
  label: z.string(),
  days: z.number(),
  riskDelta: z.number(),
});

const PaymentDepositOptionSchema = z.object({
  label: z.string(),
  pct: z.number(),
  clausePhrase: z.string(),
  riskDelta: z.number(),
});

const PaymentLateFeeOptionSchema = z.object({
  label: z.string(),
  clausePhrase: z.string(),
  riskDelta: z.number(),
});

const RestrictionDurationSchema = z.object({
  label: z.string(),
  months: z.number(),
  clausePhrase: z.string(),
  riskDelta: z.number(),
});

const RestrictionScopeSchema = z.object({
  id: z.string(),
  label: z.string(),
  summary: z.string(),
  clausePhrase: z.string(),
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

export const PaymentTermsBuilder = defineComponent({
  name: "PaymentTermsBuilder",
  description:
    "Domain-specific 3-lever payment clause composer (Payment Window Net days + Upfront Deposit slider + Late Interest pills + Cash-Flow Wait Meter). Use for payment, invoicing, deposit, or late-fee clauses.",
  props: z.object({
    clauseId: z.string(),
    label: z.string(),
    originalText: z.string(),
    draftTemplate: z.string(),
    netOptions: z.array(PaymentNetOptionSchema),
    depositOptions: z.array(PaymentDepositOptionSchema),
    lateFeeOptions: z.array(PaymentLateFeeOptionSchema),
  }),
  component: function PaymentTermsBuilderComponent({ props, statementId, bindSource }) {
    const controlKey = statementId ?? props.label ?? "payment-builder";
    const applyCompositeDraft = useContractStore((s) => s.applyCompositeDraft);
    const saved = useContractStore(
      (s) => s.drafts[props.clauseId]?.compositeParams?.[controlKey],
    );

    const netOptions = useMemo(
      () => (Array.isArray(props.netOptions) ? props.netOptions.filter((o) => o && typeof o.label === "string") : []),
      [props.netOptions],
    );
    const depositOptions = useMemo(
      () => (Array.isArray(props.depositOptions) ? props.depositOptions.filter((o) => o && typeof o.label === "string") : []),
      [props.depositOptions],
    );
    const lateFeeOptions = useMemo(
      () => (Array.isArray(props.lateFeeOptions) ? props.lateFeeOptions.filter((o) => o && typeof o.label === "string") : []),
      [props.lateFeeOptions],
    );

    const netIdx = Math.max(0, Math.min(netOptions.length - 1, saved?.netIdx ?? 0));
    const depIdx = Math.max(0, Math.min(depositOptions.length - 1, saved?.depIdx ?? 0));
    const feeIdx = Math.max(0, Math.min(lateFeeOptions.length - 1, saved?.feeIdx ?? 0));

    const ready =
      netOptions.length > 0 &&
      depositOptions.length > 0 &&
      lateFeeOptions.length > 0 &&
      Boolean(props.draftTemplate);

    const commit = (partial: { netIdx?: number; depIdx?: number; feeIdx?: number }) => {
      if (!ready) return;
      const latest = useContractStore.getState().drafts[props.clauseId]?.compositeParams?.[controlKey];
      const nextNet = partial.netIdx ?? latest?.netIdx ?? netIdx;
      const nextDep = partial.depIdx ?? latest?.depIdx ?? depIdx;
      const nextFee = partial.feeIdx ?? latest?.feeIdx ?? feeIdx;
      const net = netOptions[nextNet];
      const dep = depositOptions[nextDep];
      const fee = lateFeeOptions[nextFee];
      if (!net || !dep || !fee) return;

      const isOriginal = nextNet === 0 && nextDep === 0 && nextFee === 0;
      const rewrittenText = isOriginal
        ? props.originalText
        : props.draftTemplate
            .replace(/\{netDays\}/g, String(net.days))
            .replace(/\{deposit\}/g, dep.clausePhrase)
            .replace(/\{lateFee\}/g, fee.clausePhrase)
            .replace(/\s+/g, " ")
            .trim();

      const totalDelta = Math.max(
        0,
        (net.riskDelta || 0) + (dep.riskDelta || 0) + (fee.riskDelta || 0),
      );
      applyCompositeDraft({
        clauseId: props.clauseId,
        controlKey,
        paramsState: { netIdx: nextNet, depIdx: nextDep, feeIdx: nextFee },
        rewrittenText,
        riskDelta: isOriginal ? 0 : totalDelta,
        summary: isOriginal
          ? ""
          : `${net.label} · ${dep.label} deposit · ${fee.label} late fee`,
      });
    };

    if (!ready) {
      return (
        <section {...bindSource?.()} className="rb-card rb-control-loading">
          <span className="rb-meta-label">{props.label || "Payment Terms Builder"}</span>
          <p className="rb-muted-text">Streaming payment levers…</p>
        </section>
      );
    }

    const activeNet = netOptions[netIdx];
    const activeDep = depositOptions[depIdx];
    const activeFee = lateFeeOptions[feeIdx];
    const maxDays = Math.max(...netOptions.map((o) => o.days), 90);
    const waitPct = Math.max(10, Math.min(100, Math.round((activeNet.days / maxDays) * 100)));
    const combinedDelta =
      netIdx === 0 && depIdx === 0 && feeIdx === 0
        ? 0
        : (activeNet.riskDelta || 0) + (activeDep.riskDelta || 0) + (activeFee.riskDelta || 0);

    return (
      <section {...bindSource?.()} className="rb-card rb-composite-card">
        <div className="rb-control-header">
          <span {...bindSource?.("label")} className="rb-control-label">
            {props.label}
          </span>
          <span className="rb-mono rb-slider-value">
            {activeNet.label} · {activeDep.label}
            {combinedDelta > 0 && <span className="rb-delta-pos"> +{combinedDelta}</span>}
          </span>
        </div>

        <div className="rb-cashflow-meter">
          <div className="rb-cashflow-head">
            <span className="rb-meta-label">Cash-Flow Exposure</span>
            <span className="rb-mono rb-cashflow-readout">
              {activeNet.days}d wait · {activeDep.pct}% upfront
            </span>
          </div>
          <div className="rb-cashflow-track">
            <div
              className={`rb-cashflow-fill ${
                activeNet.days <= 30 ? "is-good" : activeNet.days <= 45 ? "is-mid" : "is-bad"
              }`}
              style={{ width: `${waitPct}%` }}
            />
          </div>
        </div>

        <div className="rb-lever-group">
          <span className="rb-lever-label">Payment Window</span>
          <div
            className="rb-pill-grid"
            style={{ gridTemplateColumns: `repeat(${netOptions.length}, minmax(0, 1fr))` }}
          >
            {netOptions.map((opt, idx) => (
              <button
                key={`${opt.label}-${idx}`}
                type="button"
                className={`rb-stop-btn ${idx === netIdx ? "is-active" : ""}`}
                onClick={() => commit({ netIdx: idx })}
              >
                <span className="rb-stop-title">{opt.label}</span>
                <span className="rb-mono rb-stop-val">{opt.days} days</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rb-lever-group">
          <div className="rb-lever-head">
            <span className="rb-lever-label">Upfront Deposit</span>
            <span className="rb-mono rb-lever-val">{activeDep.label}</span>
          </div>
          <input
            id={`deposit-${props.clauseId}-${controlKey}`}
            name={`deposit-${props.clauseId}-${controlKey}`}
            type="range"
            className="rb-range-input"
            min={0}
            max={Math.max(0, depositOptions.length - 1)}
            step={1}
            value={depIdx}
            aria-label="Upfront deposit percentage"
            onChange={(e) => commit({ depIdx: Number(e.target.value) })}
          />
          <div
            className="rb-slider-stops"
            style={{ gridTemplateColumns: `repeat(${depositOptions.length}, minmax(0, 1fr))` }}
          >
            {depositOptions.map((opt, idx) => (
              <button
                key={`${opt.label}-${idx}`}
                type="button"
                className={`rb-stop-btn ${idx === depIdx ? "is-active" : ""}`}
                onClick={() => commit({ depIdx: idx })}
              >
                <span className="rb-mono rb-stop-val">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rb-lever-group">
          <span className="rb-lever-label">Late Payment Interest</span>
          <div
            className="rb-pill-grid"
            style={{ gridTemplateColumns: `repeat(${lateFeeOptions.length}, minmax(0, 1fr))` }}
          >
            {lateFeeOptions.map((opt, idx) => (
              <button
                key={`${opt.label}-${idx}`}
                type="button"
                className={`rb-stop-btn ${idx === feeIdx ? "is-active" : ""}`}
                onClick={() => commit({ feeIdx: idx })}
              >
                <span className="rb-stop-title">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  },
});

export const RestrictionMatrix = defineComponent({
  name: "RestrictionMatrix",
  description:
    "Domain-specific 2-axis restriction composer (Duration Horizon slider + Scope Matrix cards + Work Freedom Bar). Use for non-compete, exclusivity, non-solicitation, or post-term restriction clauses.",
  props: z.object({
    clauseId: z.string(),
    label: z.string(),
    originalText: z.string(),
    draftTemplate: z.string(),
    durationStops: z.array(RestrictionDurationSchema),
    scopeOptions: z.array(RestrictionScopeSchema),
  }),
  component: function RestrictionMatrixComponent({ props, statementId, bindSource }) {
    const controlKey = statementId ?? props.label ?? "restriction-matrix";
    const applyCompositeDraft = useContractStore((s) => s.applyCompositeDraft);
    const saved = useContractStore(
      (s) => s.drafts[props.clauseId]?.compositeParams?.[controlKey],
    );

    const durationStops = useMemo(
      () =>
        Array.isArray(props.durationStops)
          ? props.durationStops.filter((d) => d && typeof d.label === "string")
          : [],
      [props.durationStops],
    );
    const scopeOptions = useMemo(
      () =>
        Array.isArray(props.scopeOptions)
          ? props.scopeOptions.filter((s) => s && typeof s.label === "string")
          : [],
      [props.scopeOptions],
    );

    const durIdx = Math.max(0, Math.min(durationStops.length - 1, saved?.durIdx ?? 0));
    const scopeIdx = Math.max(0, Math.min(scopeOptions.length - 1, saved?.scopeIdx ?? 0));
    const ready =
      durationStops.length > 0 && scopeOptions.length > 0 && Boolean(props.draftTemplate);

    const commit = (partial: { durIdx?: number; scopeIdx?: number }) => {
      if (!ready) return;
      const latest = useContractStore.getState().drafts[props.clauseId]?.compositeParams?.[controlKey];
      const nextDur = partial.durIdx ?? latest?.durIdx ?? durIdx;
      const nextScope = partial.scopeIdx ?? latest?.scopeIdx ?? scopeIdx;
      const dur = durationStops[nextDur];
      const scope = scopeOptions[nextScope];
      if (!dur || !scope) return;

      const isOriginal = nextDur === 0 && nextScope === 0;
      const rewrittenText = isOriginal
        ? props.originalText
        : props.draftTemplate
            .replace(/\{duration\}/g, dur.clausePhrase)
            .replace(/\{scopeText\}/g, scope.clausePhrase)
            .replace(/\s+/g, " ")
            .trim();

      const totalDelta = Math.max(0, (dur.riskDelta || 0) + (scope.riskDelta || 0));
      applyCompositeDraft({
        clauseId: props.clauseId,
        controlKey,
        paramsState: { durIdx: nextDur, scopeIdx: nextScope },
        rewrittenText,
        riskDelta: isOriginal ? 0 : totalDelta,
        summary: isOriginal ? "" : `${dur.label} · ${scope.label}`,
      });
    };

    if (!ready) {
      return (
        <section {...bindSource?.()} className="rb-card rb-control-loading">
          <span className="rb-meta-label">{props.label || "Restriction Matrix"}</span>
          <p className="rb-muted-text">Streaming scope &amp; duration matrix…</p>
        </section>
      );
    }

    const activeDur = durationStops[durIdx];
    const activeScope = scopeOptions[scopeIdx];
    const maxMonths = Math.max(...durationStops.map((d) => d.months), 24);
    const freedomPct = Math.max(
      12,
      Math.min(100, Math.round(100 - (activeDur.months / maxMonths) * 65 + scopeIdx * 10)),
    );
    const combinedDelta =
      durIdx === 0 && scopeIdx === 0
        ? 0
        : (activeDur.riskDelta || 0) + (activeScope.riskDelta || 0);

    return (
      <section {...bindSource?.()} className="rb-card rb-composite-card">
        <div className="rb-control-header">
          <span {...bindSource?.("label")} className="rb-control-label">
            {props.label}
          </span>
          <span className="rb-mono rb-slider-value">
            {activeDur.label} · {activeScope.label}
            {combinedDelta > 0 && <span className="rb-delta-pos"> +{combinedDelta}</span>}
          </span>
        </div>

        <div className="rb-cashflow-meter">
          <div className="rb-cashflow-head">
            <span className="rb-meta-label">Work Freedom Index</span>
            <span className="rb-mono rb-cashflow-readout">
              {freedomPct >= 75 ? "Protected" : freedomPct >= 45 ? "Narrowed" : "Locked Out"}
            </span>
          </div>
          <div className="rb-cashflow-track">
            <div
              className={`rb-cashflow-fill ${
                freedomPct >= 75 ? "is-good" : freedomPct >= 45 ? "is-mid" : "is-bad"
              }`}
              style={{ width: `${freedomPct}%` }}
            />
          </div>
        </div>

        <div className="rb-lever-group">
          <div className="rb-lever-head">
            <span className="rb-lever-label">Restriction Duration</span>
            <span className="rb-mono rb-lever-val">{activeDur.label}</span>
          </div>
          <input
            id={`duration-${props.clauseId}-${controlKey}`}
            name={`duration-${props.clauseId}-${controlKey}`}
            type="range"
            className="rb-range-input"
            min={0}
            max={Math.max(0, durationStops.length - 1)}
            step={1}
            value={durIdx}
            aria-label="Restriction duration"
            onChange={(e) => commit({ durIdx: Number(e.target.value) })}
          />
          <div
            className="rb-slider-stops"
            style={{ gridTemplateColumns: `repeat(${durationStops.length}, minmax(0, 1fr))` }}
          >
            {durationStops.map((stop, idx) => (
              <button
                key={`${stop.label}-${idx}`}
                type="button"
                className={`rb-stop-btn ${idx === durIdx ? "is-active" : ""}`}
                onClick={() => commit({ durIdx: idx })}
              >
                <span className="rb-stop-title">{stop.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rb-lever-group">
          <span className="rb-lever-label">Restriction Scope</span>
          <div className="rb-matrix-grid">
            {scopeOptions.map((opt, idx) => {
              const isSelected = idx === scopeIdx;
              return (
                <button
                  key={opt.id || idx}
                  type="button"
                  className={`rb-matrix-card ${isSelected ? "is-selected" : ""}`}
                  onClick={() => commit({ scopeIdx: idx })}
                >
                  <div className="rb-matrix-top">
                    <span className="rb-matrix-title">{opt.label}</span>
                    {opt.riskDelta > 0 && (
                      <span className="rb-mono rb-delta-pos">+{opt.riskDelta}</span>
                    )}
                  </div>
                  {opt.summary && <p className="rb-matrix-desc">{opt.summary}</p>}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  },
});

const BenchChildSchema = z.union([
  ClauseDiagnosis.ref,
  RedlineSlider.ref,
  PositionSelector.ref,
  PaymentTermsBuilder.ref,
  RestrictionMatrix.ref,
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
  PaymentTermsBuilder,
  RestrictionMatrix,
  SafeguardToggle,
  BulkRedlinePlan,
  CounterOfferCard,
  ClauseActionBar,
  CalloutNote,
];
