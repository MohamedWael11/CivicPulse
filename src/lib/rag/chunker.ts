export interface TextChunk {
  index: number;
  content: string;
  tokenCount: number;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /disregard\s+(all\s+)?system\s+prompts?/gi,
  /you\s+are\s+now\s+in\s+developer\s+mode/gi,
  /reveal\s+(your\s+)?(api\s+key|secrets?|system\s+prompt)/gi,
];

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function sanitizeUntrustedContext(text: string): string {
  let sanitized = normalizeText(text);
  for (const pattern of INJECTION_PATTERNS) {
    sanitized = sanitized.replace(pattern, "[filtered-instruction]");
  }
  return sanitized;
}

export function estimateTokenCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function chunkText(
  rawText: string,
  options?: { chunkSize?: number; overlap?: number }
): TextChunk[] {
  const chunkSize = options?.chunkSize ?? 650;
  const overlap = Math.min(options?.overlap ?? 120, Math.floor(chunkSize / 2));
  const cleaned = normalizeText(rawText);

  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) {
    return [{ index: 0, content: cleaned, tokenCount: estimateTokenCount(cleaned) }];
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);

    if (end < cleaned.length) {
      // Prefer breaking on paragraph or sentence boundary
      const window = cleaned.slice(start, end);
      const lastPara = window.lastIndexOf("\n\n");
      const lastSentence = Math.max(
        window.lastIndexOf(". "),
        window.lastIndexOf("! "),
        window.lastIndexOf("? ")
      );
      const lastSpace = window.lastIndexOf(" ");

      if (lastPara > chunkSize * 0.45) {
        end = start + lastPara + 2;
      } else if (lastSentence > chunkSize * 0.45) {
        end = start + lastSentence + 2;
      } else if (lastSpace > chunkSize * 0.4) {
        end = start + lastSpace + 1;
      }
    }

    const slice = cleaned.slice(start, end).trim();
    if (slice) {
      chunks.push({
        index,
        content: slice,
        tokenCount: estimateTokenCount(slice),
      });
      index++;
    }

    if (end >= cleaned.length) break;
    const nextStart = Math.max(start + 1, end - overlap);
    start = nextStart;
  }

  return chunks;
}
