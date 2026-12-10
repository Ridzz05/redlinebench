import JSZip from "jszip";
import type { ContractDocument } from "@/lib/contracts";
import { computeBaseScore, computeFairnessScore } from "@/lib/contracts";
import { diffWords } from "@/lib/diff";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildTextRun(text: string, opts?: { bold?: boolean; italic?: boolean; sizeHalfPt?: number; color?: string }): string {
  const rPrParts: string[] = [];
  if (opts?.bold) rPrParts.push("<w:b/>");
  if (opts?.italic) rPrParts.push("<w:i/>");
  if (opts?.sizeHalfPt) rPrParts.push(`<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`);
  if (opts?.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`);
  const rPr = rPrParts.length > 0 ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
        <w:color w:val="171614"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr>
  </w:style>
</w:styles>`;

export function buildDocumentXml(contract: ContractDocument, author = "RedlineBench"): string {
  const isoDate = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const baseScore = computeBaseScore(contract.clauses);
  const fairnessScore = computeFairnessScore(contract.clauses);

  let revId = 1;
  const paragraphs: string[] = [];

  // Title header
  paragraphs.push(
    `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr>${buildTextRun(contract.title, {
      bold: true,
      sizeHalfPt: 34,
      color: "171614",
    })}</w:p>`,
  );

  // Meta line
  paragraphs.push(
    `<w:p><w:pPr><w:spacing w:after="240"/></w:pPr>${buildTextRun(
      `${contract.parties} · ${contract.jurisdiction} · Fairness Score ${baseScore} -> ${fairnessScore}/100`,
      { italic: true, sizeHalfPt: 19, color: "5D574F" },
    )}</w:p>`,
  );

  for (const clause of contract.clauses) {
    const statusTag =
      clause.status === "accepted"
        ? " [LOCKED IN]"
        : clause.proposedText.trim() !== clause.originalText.trim()
          ? " [REDLINED]"
          : "";

    paragraphs.push(
      `<w:p><w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr>${buildTextRun(
        `Section ${clause.number} — ${clause.title}${statusTag}`,
        { bold: true, sizeHalfPt: 24, color: "171614" },
      )}</w:p>`,
    );

    const isEdited = clause.proposedText.trim() !== clause.originalText.trim();
    if (!isEdited) {
      paragraphs.push(`<w:p>${buildTextRun(clause.originalText)}</w:p>`);
    } else {
      const tokens = diffWords(clause.originalText, clause.proposedText);
      const runs = tokens
        .map((tok) => {
          if (tok.type === "equal") {
            return buildTextRun(tok.value);
          }
          const id = revId++;
          if (tok.type === "delete") {
            return `<w:del w:id="${id}" w:author="${escapeXml(author)}" w:date="${isoDate}"><w:r><w:rPr><w:color w:val="991B1B"/></w:rPr><w:delText xml:space="preserve">${escapeXml(tok.value)}</w:delText></w:r></w:del>`;
          }
          return `<w:ins w:id="${id}" w:author="${escapeXml(author)}" w:date="${isoDate}"><w:r><w:rPr><w:color w:val="166534"/></w:rPr><w:t xml:space="preserve">${escapeXml(tok.value)}</w:t></w:r></w:ins>`;
        })
        .join("");
      paragraphs.push(`<w:p>${runs}</w:p>`);
    }

    if (isEdited && clause.changeSummary) {
      paragraphs.push(
        `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr>${buildTextRun(
          `Redline Note: ${clause.changeSummary} (Clause Score: ${clause.currentScore}/100)`,
          { italic: true, sizeHalfPt: 18, color: "C2410C" },
        )}</w:p>`,
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${paragraphs.join("\n    ")}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;
}

export async function buildRedlineDocxBuffer(
  contract: ContractDocument,
  author = "RedlineBench",
): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", CONTENT_TYPES_XML);
  zip.file("_rels/.rels", ROOT_RELS_XML);
  zip.file("word/_rels/document.xml.rels", DOC_RELS_XML);
  zip.file("word/styles.xml", STYLES_XML);
  zip.file("word/document.xml", buildDocumentXml(contract, author));

  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

export async function buildRedlineDocxBlob(
  contract: ContractDocument,
  author = "RedlineBench",
): Promise<Blob> {
  const bytes = await buildRedlineDocxBuffer(contract, author);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
