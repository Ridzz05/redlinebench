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
  const [extracting, setExtracting] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploadedInfo, setUploadedInfo] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const busy = scanning || extracting;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const processFile = async (file: File) => {
    setFileError(null);
    setUploadedInfo(null);

    if (file.size > 4 * 1024 * 1024) {
      setFileError("File exceeds 4 MB limit.");
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "txt" || ext === "md") {
      const text = await file.text();
      setRawText(text);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ""));
      }
      setUploadedInfo(`Loaded ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`);
      return;
    }

    setExtracting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/extract", {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => null)) as {
        title?: string;
        text?: string;
        format?: string;
        pages?: number;
        error?: { message?: string };
      } | null;

      if (!res.ok || !data?.text) {
        setFileError(
          data?.error?.message || "Could not extract text from this document.",
        );
        return;
      }

      setRawText(data.text);
      if (!title.trim() && data.title) {
        setTitle(data.title);
      }
      const pageLabel = data.pages ? ` · ${data.pages} page${data.pages === 1 ? "" : "s"}` : "";
      setUploadedInfo(`Extracted ${file.name}${pageLabel}`);
    } catch {
      setFileError("Network error while extracting document text.");
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (busy) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rawText.trim().length < 30 || busy) return;
    onSubmit(title.trim() || "Uploaded Agreement", rawText);
  };

  return (
    <div
      className="rb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form className="rb-modal" onSubmit={handleSubmit}>
        <div className="rb-modal-head">
          <h2 id="paste-modal-title" className="rb-modal-title">
            Upload or Paste Your Contract
          </h2>
          <button
            type="button"
            className="rb-btn rb-btn--ghost rb-btn--sm"
            disabled={busy}
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div
          className={`rb-dropzone ${dragActive ? "is-drag-over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <div className="rb-dropzone-copy">
            <strong>
              {extracting
                ? "Extracting clauses from document…"
                : "Drop a .pdf, .docx, .txt, or .md contract here"}
            </strong>
            <span className="rb-muted-text">
              Max 4 MB · Text stays private in your session
            </span>
          </div>
          <label className="rb-btn rb-btn--secondary rb-btn--sm">
            Choose File
            <input
              id="custom-contract-file"
              name="customContractFile"
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
              onChange={handleFileChange}
              disabled={busy}
              style={{ display: "none" }}
            />
          </label>
        </div>

        {uploadedInfo && (
          <div className="rb-upload-status rb-mono" role="status">
            ✓ {uploadedInfo}
          </div>
        )}
        {fileError && (
          <div className="rb-upload-error" role="alert">
            {fileError}
          </div>
        )}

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
            disabled={busy}
          />
        </label>

        <label className="rb-field">
          <span className="rb-field-label">
            Contract Clauses (editable preview — separate sections with a blank line)
          </span>
          <textarea
            id="custom-contract-body"
            name="customContractBody"
            className="rb-textarea"
            placeholder="1. Payment Terms&#10;Client shall pay invoices within 90 days...&#10;&#10;2. Intellectual Property&#10;Contractor assigns all inventions..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            disabled={busy}
            required
          />
        </label>

        <div className="rb-modal-foot">
          <span className="rb-muted-text rb-mono" style={{ fontSize: 11 }}>
            {rawText.trim().length > 0 ? `${rawText.trim().length} chars ready` : "Supports PDF, Word (.docx), Markdown & Text"}
          </span>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="rb-btn rb-btn--ghost"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn--primary"
              disabled={busy || rawText.trim().length < 30}
            >
              {scanning ? "Scanning Risks…" : "Scan & Open Bench"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
