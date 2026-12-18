import { type FSWatcher, watch } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, resolve } from "node:path";
import type { RpcInput, SubscriptionEvent, SubscriptionInput } from "@getpaseo/plugin";
import type { PluginHandlerContext, PluginSubscriptionContext } from "@getpaseo/plugin/server";
import type { readHtmlRpc, watchHtmlSubscription } from "../shared/schema";

const MAX_HTML_BYTES = 16 * 1024 * 1024;
const ALLOWED_EXTS = new Set([".html", ".htm", ".svg"]);
const WATCH_DEBOUNCE_MS = 120;

async function resolveAgentCwd(
  agentId: string | undefined,
  context: PluginHandlerContext,
): Promise<string | null> {
  if (!agentId) return null;
  const ref = context.paseo.agents.ref(agentId);
  const current = ref.current();
  if (current?.cwd) return current.cwd;
  try {
    const refreshed = await ref.refresh();
    return refreshed?.agent.cwd ?? null;
  } catch {
    return null;
  }
}

async function resolveTargetHtmlPath(
  rawPath: string,
  agentId: string | undefined,
  context: PluginHandlerContext,
): Promise<{ ok: true; resolvedPath: string } | { ok: false; error: string; resolvedPath?: string }> {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return { ok: false, error: "Empty HTML path" };
  }

  let targetPath = trimmed;
  if (targetPath.startsWith("~/")) {
    targetPath = resolve(homedir(), targetPath.slice(2));
  } else if (!isAbsolute(targetPath)) {
    const cwd = await resolveAgentCwd(agentId, context);
    if (!cwd) {
      return { ok: false, error: `Relative path "${trimmed}" requires an active agent cwd` };
    }
    targetPath = resolve(cwd, targetPath);
  }

  const ext = extname(targetPath).toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    return {
      ok: false,
      resolvedPath: targetPath,
      error: `Unsupported HTML file type "${ext || "(none)"}" (expected .html, .htm, or .svg)`,
    };
  }

  return { ok: true, resolvedPath: targetPath };
}

async function loadHtmlFromDisk(resolvedPath: string): Promise<
  | { ok: true; html: string; mtimeMs: number; size: number; resolvedPath: string }
  | { ok: false; error: string; code?: string; resolvedPath: string }
> {
  try {
    const info = await stat(resolvedPath);
    if (!info.isFile()) {
      return { ok: false, resolvedPath, error: "Path is not a file" };
    }
    if (info.size > MAX_HTML_BYTES) {
      return {
        ok: false,
        resolvedPath,
        error: `HTML file is too large (${(info.size / 1024 / 1024).toFixed(1)} MB; max ${Math.round(MAX_HTML_BYTES / 1024 / 1024)} MB)`,
      };
    }
    const html = await readFile(resolvedPath, "utf8");
    return {
      ok: true,
      html,
      mtimeMs: info.mtimeMs,
      size: info.size,
      resolvedPath,
    };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err && typeof err.code === "string"
        ? err.code
        : undefined;
    return {
      ok: false,
      code,
      resolvedPath,
      error: err instanceof Error ? err.message : "Could not read HTML file",
    };
  }
}

export async function readHtml(
  { path: rawPath, agentId }: RpcInput<typeof readHtmlRpc>,
  context: PluginHandlerContext,
) {
  const resolved = await resolveTargetHtmlPath(rawPath, agentId, context);
  if (!resolved.ok) {
    return {
      ok: false,
      resolvedPath: resolved.resolvedPath,
      error: resolved.error,
    };
  }

  const loaded = await loadHtmlFromDisk(resolved.resolvedPath);
  if (!loaded.ok) {
    return {
      ok: false,
      resolvedPath: loaded.resolvedPath,
      error: loaded.error,
    };
  }

  return {
    ok: true,
    html: loaded.html,
    resolvedPath: loaded.resolvedPath,
    mtimeMs: loaded.mtimeMs,
    size: loaded.size,
  };
}

export async function watchHtml(
  { path: rawPath, agentId }: SubscriptionInput<typeof watchHtmlSubscription>,
  context: PluginSubscriptionContext<SubscriptionEvent<typeof watchHtmlSubscription>>,
) {
  const resolved = await resolveTargetHtmlPath(rawPath, agentId, context);
  if (!resolved.ok) {
    await context.push({
      type: "error",
      resolvedPath: resolved.resolvedPath,
      error: resolved.error,
    });
    return;
  }

  const targetPath = resolved.resolvedPath;
  const targetDir = dirname(targetPath);
  const targetName = basename(targetPath);

  let lastHtml: string | null = null;
  let lastMtimeMs: number | null = null;
  let wasMissing = false;

  const initial = await loadHtmlFromDisk(targetPath);
  if (context.signal.aborted) return;

  if (initial.ok) {
    lastHtml = initial.html;
    lastMtimeMs = initial.mtimeMs;
    await context.push({
      type: "snapshot",
      html: initial.html,
      resolvedPath: targetPath,
      mtimeMs: initial.mtimeMs,
      size: initial.size,
    });
  } else if (initial.code === "ENOENT") {
    wasMissing = true;
    await context.push({
      type: "deleted",
      resolvedPath: targetPath,
      error: initial.error,
    });
  } else {
    await context.push({
      type: "error",
      resolvedPath: targetPath,
      error: initial.error,
    });
  }

  if (context.signal.aborted) return;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let watcher: FSWatcher | null = null;

  const checkForUpdate = async () => {
    if (context.signal.aborted) return;
    const next = await loadHtmlFromDisk(targetPath);
    if (context.signal.aborted) return;

    if (next.ok) {
      if (wasMissing || next.html !== lastHtml || next.mtimeMs !== lastMtimeMs) {
        wasMissing = false;
        lastHtml = next.html;
        lastMtimeMs = next.mtimeMs;
        await context.push({
          type: "changed",
          html: next.html,
          resolvedPath: targetPath,
          mtimeMs: next.mtimeMs,
          size: next.size,
        });
      }
    } else if (next.code === "ENOENT") {
      if (!wasMissing) {
        wasMissing = true;
        lastHtml = null;
        lastMtimeMs = null;
        await context.push({
          type: "deleted",
          resolvedPath: targetPath,
          error: next.error,
        });
      }
    } else {
      await context.push({
        type: "error",
        resolvedPath: targetPath,
        error: next.error,
      });
    }
  };

  const scheduleCheck = () => {
    if (context.signal.aborted) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void checkForUpdate();
    }, WATCH_DEBOUNCE_MS);
  };

  try {
    watcher = watch(targetDir, { persistent: false }, (_eventType, filename) => {
      if (filename && String(filename) !== targetName) return;
      scheduleCheck();
    });
    watcher.on("error", () => {
      // Directory watch errors should not crash the daemon subprocess.
    });
  } catch (err) {
    await context.push({
      type: "error",
      resolvedPath: targetPath,
      error: err instanceof Error ? `Watch failed: ${err.message}` : "Could not watch HTML file",
    });
    return;
  }

  return () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (watcher) {
      watcher.close();
      watcher = null;
    }
  };
}
