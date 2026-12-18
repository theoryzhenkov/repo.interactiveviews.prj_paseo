export type HtmlBridgeMode = "inline" | "file" | "panel" | "file-panel";

export interface HtmlBridgeMeta {
  hosted: true;
  version: 1;
  mode: HtmlBridgeMode;
  agentId?: string;
  path?: string;
  title?: string;
  mtimeMs?: number;
}

export type InboundHtmlMessage =
  | { kind: "ready" }
  | { kind: "send"; text: string }
  | { kind: "draft"; text: string }
  | { kind: "action"; id: string; label?: string; payload?: unknown };

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

/**
 * Injects a tiny `window.__paseo` helper and host metadata right before the page's
 * own scripts run, without touching standalone HTML behavior outside Paseo.
 */
export function injectPaseoBridge(rawHtml: string, meta: HtmlBridgeMeta): string {
  const serialized = safeInlineJson(meta);
  const bootstrap = `<script>(function(){var m=${serialized};var p=document.documentElement&&document.documentElement.dataset?document.documentElement.dataset.paseoPlatform:undefined;var api={hosted:true,version:m.version,mode:m.mode,platform:p||"web",agentId:m.agentId,path:m.path,title:m.title,mtimeMs:m.mtimeMs,send:function(text){window.parent.postMessage({type:"send",text:String(text)},"*");},draft:function(text){window.parent.postMessage({type:"draft",text:String(text)},"*");},action:function(id,payload,label){window.parent.postMessage({type:"action",id:String(id),payload:payload,label:label},"*");},ready:function(){window.parent.postMessage({type:"ready"},"*");},onInit:function(fn){window.addEventListener("message",function(ev){if(ev.data&&ev.data.type==="paseo:init")fn(ev.data);});}};window.__paseo=api;try{window.dispatchEvent(new CustomEvent("paseo:ready",{detail:api}));}catch(_){}})();</script>`;

  const headMatch = /<head(\s[^>]*)?>/i.exec(rawHtml);
  if (headMatch) {
    const idx = headMatch.index + headMatch[0].length;
    return `${rawHtml.slice(0, idx)}${bootstrap}${rawHtml.slice(idx)}`;
  }

  const htmlMatch = /<html(\s[^>]*)?>/i.exec(rawHtml);
  if (htmlMatch) {
    const idx = htmlMatch.index + htmlMatch[0].length;
    return `${rawHtml.slice(0, idx)}<head>${bootstrap}</head>${rawHtml.slice(idx)}`;
  }

  return `${bootstrap}${rawHtml}`;
}

export function parseInboundHtmlMessage(message: unknown): InboundHtmlMessage | null {
  if (!message || typeof message !== "object") return null;
  const msg = message as Record<string, unknown>;
  const type = msg.type;

  if (type === "ready") {
    return { kind: "ready" };
  }

  if (type === "send" && typeof msg.text === "string" && msg.text.trim()) {
    return { kind: "send", text: msg.text.trim() };
  }

  if (type === "draft" && typeof msg.text === "string" && msg.text.trim()) {
    return { kind: "draft", text: msg.text.trim() };
  }

  if (type === "action" && typeof msg.id === "string" && msg.id.trim()) {
    return {
      kind: "action",
      id: msg.id.trim(),
      label: typeof msg.label === "string" && msg.label.trim() ? msg.label.trim() : undefined,
      payload: msg.payload,
    };
  }

  return null;
}

export function basenameOf(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  const normalized = filePath.replaceAll("\\", "/");
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}

export function formatActionPrompt(
  action: { id: string; label?: string; payload?: unknown },
  source: { title?: string; path?: string },
): string {
  const srcName = source.path ? basenameOf(source.path) : source.title;
  const attrs = [`id="${action.id}"`];
  if (srcName) attrs.push(`source="${srcName}"`);
  if (source.path) attrs.push(`path="${source.path}"`);

  const lines = [`[iview:action ${attrs.join(" ")}]`];
  if (action.label) {
    lines.push(action.label);
  }
  if (action.payload !== undefined) {
    let serialized = "";
    try {
      serialized = JSON.stringify(action.payload, null, 2);
    } catch {
      serialized = String(action.payload);
    }
    lines.push("```json", serialized, "```");
  }
  return lines.join("\n");
}
