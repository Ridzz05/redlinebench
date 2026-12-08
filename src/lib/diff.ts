export type DiffToken = {
  type: "equal" | "delete" | "insert";
  value: string;
};

/**
 * Word-level LCS diff with phrase coalescing so legal redlines render as clean
 * contiguous deletions + insertions instead of choppy alternating word fragments.
 */
export function diffWords(original: string, proposed: string): DiffToken[] {
  if (original === proposed) {
    return [{ type: "equal", value: original }];
  }

  const a = tokenizeWords(original);
  const b = tokenizeWords(proposed);

  // Guard against extreme token lengths by falling back to paragraph diff
  if (a.length * b.length > 250_000) {
    return [
      { type: "delete", value: original + " " },
      { type: "insert", value: proposed },
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].word === b[j].word) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (a[i].word === b[j].word) {
      raw.push({ type: "equal", value: b[j].raw });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "delete", value: a[i].raw });
      i++;
    } else {
      raw.push({ type: "insert", value: b[j].raw });
      j++;
    }
  }

  while (i < m) raw.push({ type: "delete", value: a[i++].raw });
  while (j < n) raw.push({ type: "insert", value: b[j++].raw });

  const merged = mergeAdjacent(raw);
  return coalesceNoiseBridges(merged);
}

function tokenizeWords(text: string): Array<{ word: string; raw: string }> {
  const matches = text.match(/\S+\s*/g) ?? [];
  return matches.map((raw) => ({ word: raw.trim(), raw }));
}

function mergeAdjacent(tokens: DiffToken[]): DiffToken[] {
  const out: DiffToken[] = [];
  for (const token of tokens) {
    if (!token.value) continue;
    const prev = out[out.length - 1];
    if (prev && prev.type === token.type) {
      prev.value += token.value;
    } else {
      out.push({ ...token });
    }
  }
  return out;
}

/**
 * Collapses tiny 1–2 word "equal" bridges sandwiched between edits into clean
 * contiguous delete -> insert blocks so redlines read like real Track Changes.
 */
function coalesceNoiseBridges(tokens: DiffToken[]): DiffToken[] {
  const result: DiffToken[] = [];
  let idx = 0;

  while (idx < tokens.length) {
    const curr = tokens[idx];
    if (curr.type === "equal") {
      result.push(curr);
      idx++;
      continue;
    }

    // Collect a contiguous edit cluster including tiny <=2-word equal bridges
    let end = idx;
    while (end < tokens.length) {
      const t = tokens[end];
      if (t.type !== "equal") {
        end++;
        continue;
      }
      const wordCount = t.value.trim().split(/\s+/).filter(Boolean).length;
      const hasNextEdit = end + 1 < tokens.length && tokens[end + 1].type !== "equal";
      if (wordCount <= 2 && hasNextEdit) {
        end++;
      } else {
        break;
      }
    }

    let delText = "";
    let insText = "";
    for (let k = idx; k < end; k++) {
      const t = tokens[k];
      if (t.type === "equal") {
        delText += t.value;
        insText += t.value;
      } else if (t.type === "delete") {
        delText += t.value;
      } else {
        insText += t.value;
      }
    }

    if (delText) result.push({ type: "delete", value: delText });
    if (insText) result.push({ type: "insert", value: insText });
    idx = end;
  }

  return mergeAdjacent(result);
}

/**
 * Formats a clause diff as clean Markdown (~~removed~~ **added**) for clipboard export.
 */
export function formatDiffMarkdown(original: string, proposed: string): string {
  const tokens = diffWords(original, proposed);
  return tokens
    .map((t) => {
      if (t.type === "equal") return t.value;
      const trailingSpace = /\s+$/.test(t.value) ? " " : "";
      const core = t.value.trim();
      if (!core) return t.value;
      if (t.type === "delete") return `~~${core}~~${trailingSpace}`;
      return `**${core}**${trailingSpace}`;
    })
    .join("");
}
