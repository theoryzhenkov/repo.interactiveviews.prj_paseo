import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, isAbsolute, resolve } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { readImageRpc } from "../shared/schema";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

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

export async function readImage(
  { path: rawPath, agentId }: RpcInput<typeof readImageRpc>,
  context: PluginHandlerContext,
) {
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return { ok: false, error: "Empty image path" };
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
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) {
    return {
      ok: false,
      resolvedPath: targetPath,
      error: `Unsupported image type "${ext || "(none)"}"`,
    };
  }

  try {
    const info = await stat(targetPath);
    if (!info.isFile()) {
      return { ok: false, resolvedPath: targetPath, error: "Path is not a file" };
    }
    if (info.size > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        resolvedPath: targetPath,
        error: `Image is too large (${Math.round(info.size / 1024 / 1024)} MB; max 8 MB)`,
      };
    }
    const bytes = await readFile(targetPath);
    const dataUrl = `data:${mimeType};base64,${bytes.toString("base64")}`;
    return {
      ok: true,
      dataUrl,
      mimeType,
      resolvedPath: targetPath,
    };
  } catch (err) {
    return {
      ok: false,
      resolvedPath: targetPath,
      error: err instanceof Error ? err.message : "Could not read image",
    };
  }
}
