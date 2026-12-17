import type { MessageSegment } from "./schema";

const OPEN_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*(iview-html|iview)(?:[ \t]+(.+?))?[ \t]*$/;

export function hasInteractiveFence(text: string): boolean {
  return text.includes("```iview") || text.includes("~~~iview");
}

/**
 * Splits an assistant markdown message into alternating markdown, iview JSON,
 * and iview-html segments. Deterministic and streaming-safe.
 */
export function parseMessageSegments(
  text: string,
  phase: "streaming" | "complete",
): MessageSegment[] | null {
  if (!hasInteractiveFence(text)) return null;

  const lines = text.split(/\r?\n/);
  const segments: MessageSegment[] = [];
  let mdBuffer: string[] = [];

  let i = 0;
  let foundAny = false;

  const flushMarkdown = () => {
    const joined = mdBuffer.join("\n").trim();
    if (joined.length > 0) {
      segments.push({ kind: "markdown", text: joined });
    }
    mdBuffer = [];
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const match = OPEN_RE.exec(line);
    if (!match) {
      mdBuffer.push(line);
      i += 1;
      continue;
    }

    const fence = match[1] ?? "```";
    const lang = match[2];
    const title = match[3]?.trim() || undefined;
    const fenceChar = fence[0] ?? "`";
    const closeRe = new RegExp(`^ {0,3}${fenceChar}{${fence.length},}[ \\t]*$`);

    flushMarkdown();
    foundAny = true;

    const body: string[] = [];
    i += 1;
    let closed = false;
    while (i < lines.length) {
      const current = lines[i] ?? "";
      if (closeRe.test(current)) {
        closed = true;
        i += 1;
        break;
      }
      body.push(current);
      i += 1;
    }

    const isStreaming = !closed && phase === "streaming";
    const content = body.join("\n").trim();

    if (lang === "iview-html") {
      segments.push({
        kind: "html",
        ...(title ? { title } : {}),
        html: content,
        streaming: isStreaming,
      });
    } else {
      segments.push({
        kind: "iview",
        raw: content,
        streaming: isStreaming,
      });
    }
  }

  if (!foundAny) return null;

  flushMarkdown();
  return segments;
}
