"use client";

import React, { useEffect, useState } from "react";

interface PasteContractModalProps {
  open: boolean;
  scanning: boolean;
  onClose: () => void;
  onSubmit: (title: string, rawText: string) => void;
}

export function PasteContractModal({
  open,
  scanning,
  onClose,
  onSubmit,
}: PasteContractModalProps) {
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !scanning) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, scanning, onClose]);

  if (!open) return null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rawText.trim().length < 30) return;
    onSubmit(title.trim() || "Uploaded Agreement", rawText);
  };

  return (
    <div
      className="rb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !scanning) onClose();
      }}
    >
      <form className="rb-modal" onSubmit={handleSubmit}>
        <div className="rb-modal-head">
          <h2 id="paste-modal-title" className="rb-modal-title">
            Load Your Own Contract
          </h2>
          <button
            type="button"
            className="rb-btn rb-btn--ghost rb-btn--sm"
            disabled={scanning}
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <label className="rb-field">
          <span className="rb-field-label">Document Title</span>
          <input
            id="custom-contract-title"
            name="customContractTitle"
            type="text"
            className="rb-input"
            placeholder="e.g. Advisory Agreement, Office Lease, NDA"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={scanning}
          />
        </label>

        <label className="rb-field">
          <span className="rb-field-label">
            Paste clauses (separate sections with a blank line) or upload .txt / .md
          </span>
          <textarea
            id="custom-contract-body"
            name="customContractBody"
            className="rb-textarea"
            placeholder="1. Payment Terms&#10;Client shall pay invoices within 90 days...&#10;&#10;2. Intellectual Property&#10;Contractor assigns all inventions..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            disabled={scanning}
            required
          />
        </label>

        <div className="rb-modal-foot">
          <label className="rb-btn rb-btn--secondary rb-btn--sm">
            Upload .txt / .md
            <input
              id="custom-contract-file"
              name="customContractFile"
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={handleFile}
              disabled={scanning}
              style={{ display: "none" }}
            />
          </label>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="rb-btn rb-btn--ghost"
              disabled={scanning}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn--primary"
              disabled={scanning || rawText.trim().length < 30}
            >
              {scanning ? "Scanning Risks…" : "Scan & Open Bench"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
