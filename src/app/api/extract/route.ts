import JSZip from "jszip";
import { extractText } from "unpdf";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const docEntry = zip.file("word/document.xml");
  if (!docEntry) {
    throw new Error("Invalid .docx archive (missing word/document.xml).");
  }
  const xml = await docEntry.async("string");
  // Drop tracked deletions so extracted text reflects current contract wording
  const withoutDeletions = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, "");
  const paragraphs = withoutDeletions
    .split(/<\/w:p>/)
    .map((chunk) => {
      const texts: string[] = [];
      const re = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(chunk)) !== null) {
        if (match[0] === "<w:tab/>") {
          texts.push(" ");
        } else if (match[0] === "<w:br/>") {
          texts.push("\n");
        } else if (typeof match[1] === "string") {
          texts.push(decodeXmlEntities(match[1]));
        }
      }
      return texts.join("").replace(/[ \t]+/g, " ").trim();
    })
    .filter(Boolean);

  return paragraphs.join("\n\n");
}

function normalizePdfPages(pages: string[]): string {
  const joined = pages
    .map((p) => p.replace(/\r\n/g, "\n").trim())
    .filter(Boolean)
    .join("\n\n");

  // Promote numbered section headings (e.g., "1.1 Title" or "Section 2:") onto clean paragraph breaks
  return joined
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/([^\n])\n((?:Section\s+)?\d+(?:\.\d+)*[.):]?\s+[A-Z])/g, "$1\n\n$2")
    .trim();
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: { message: "Expected multipart/form-data upload." } },
      { status: 400, headers: { "X-Content-Type-Options": "nosniff" } },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json(
      { error: { message: "Missing file field in upload." } },
      { status: 400, headers: { "X-Content-Type-Options": "nosniff" } },
    );
  }

  if (file.size === 0) {
    return Response.json(
      { error: { message: "Uploaded file is empty." } },
      { status: 400, headers: { "X-Content-Type-Options": "nosniff" } },
    );
  }

  if (file.size > MAX_FILE_BYTES) {
    return Response.json(
      { error: { message: "File exceeds 4 MB limit." } },
      { status: 413, headers: { "X-Content-Type-Options": "nosniff" } },
    );
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const title = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Uploaded Contract";

  try {
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    let text = "";
    let pages: number | undefined;

    if (ext === "pdf" || file.type === "application/pdf") {
      const result = await extractText(bytes, { mergePages: false });
      pages = result.totalPages;
      text = normalizePdfPages(result.text);
      if (text.length < 20) {
        return Response.json(
          {
            error: {
              message:
                "No selectable text found in this PDF (it may be a scanned image). Please paste the clauses or upload a text-based PDF / .docx.",
            },
          },
          { status: 422, headers: { "X-Content-Type-Options": "nosniff" } },
        );
      }
    } else if (
      ext === "docx" ||
      file.type ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      text = await extractDocxText(bytes);
    } else if (ext === "txt" || ext === "md" || file.type.startsWith("text/")) {
      text = new TextDecoder("utf-8").decode(bytes).trim();
    } else {
      return Response.json(
        {
          error: {
            message: "Unsupported file type. Upload a .pdf, .docx, .txt, or .md contract.",
          },
        },
        { status: 415, headers: { "X-Content-Type-Options": "nosniff" } },
      );
    }

    if (text.length < 20) {
      return Response.json(
        { error: { message: "Extracted document text is too short to parse into clauses." } },
        { status: 422, headers: { "X-Content-Type-Options": "nosniff" } },
      );
    }

    return Response.json(
      {
        title,
        text: text.slice(0, 48_000),
        format: ext || "text",
        pages,
      },
      { headers: { "X-Content-Type-Options": "nosniff" } },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to extract text from document.";
    return Response.json(
      { error: { message } },
      { status: 422, headers: { "X-Content-Type-Options": "nosniff" } },
    );
  }
}
