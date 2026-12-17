import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { runSecretCommandRpc } from "../shared/schema";

const COMMAND_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_CHARS = 4_000;
const ENV_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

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

/**
 * Redacts raw, trimmed, URL-encoded, JSON-escaped, and Base64-encoded forms of
 * every submitted secret (plus non-trivial lines of multiline secrets).
 */
function redactSecrets(text: string, secretValues: readonly string[]): string {
  if (!text) return "";
  const needles = new Set<string>();

  const addVariants = (val: string) => {
    if (val.length < 3) return;
    needles.add(val);
    const trimmed = val.trim();
    if (trimmed.length >= 3) needles.add(trimmed);
    const b64 = Buffer.from(val, "utf8").toString("base64");
    if (b64.length >= 4) needles.add(b64);
    try {
      const urlEnc = encodeURIComponent(val);
      if (urlEnc.length >= 3) needles.add(urlEnc);
    } catch {
      // ignore invalid surrogate sequences
    }
    const jsonEsc = JSON.stringify(val).slice(1, -1);
    if (jsonEsc.length >= 3) needles.add(jsonEsc);
  };

  for (const val of secretValues) {
    addVariants(val);
    if (val.includes("\n")) {
      for (const line of val.split(/\r?\n/)) {
        if (line.trim().length >= 6) addVariants(line.trim());
      }
    }
  }

  // Replace longest matches first so substrings don't break longer redactions.
  const sorted = [...needles].sort((a, b) => b.length - a.length);
  let out = text;
  for (const needle of sorted) {
    if (out.includes(needle)) {
      out = out.split(needle).join("[REDACTED]");
    }
  }
  if (out.length > MAX_OUTPUT_CHARS) {
    return `${out.slice(0, MAX_OUTPUT_CHARS)}\n… [truncated]`;
  }
  return out;
}

export async function runSecretCommand(
  { agentId, command, cwd: rawCwd, secrets, stdinEnv }: RpcInput<typeof runSecretCommandRpc>,
  context: PluginHandlerContext,
) {
  const started = Date.now();
  const secretEntries = Object.entries(secrets);

  for (const [key] of secretEntries) {
    if (!ENV_NAME_RE.test(key)) {
      return {
        ok: false,
        exitCode: null,
        stdout: "",
        stderr: "",
        durationMs: Date.now() - started,
        error: `Invalid environment variable name: "${key}"`,
      };
    }
  }

  const agentCwd = await resolveAgentCwd(agentId, context);
  let resolvedCwd = agentCwd ?? process.cwd();
  if (rawCwd?.trim()) {
    const trimmed = rawCwd.trim();
    if (trimmed.startsWith("~/")) {
      resolvedCwd = resolve(homedir(), trimmed.slice(2));
    } else if (isAbsolute(trimmed)) {
      resolvedCwd = trimmed;
    } else {
      resolvedCwd = resolve(resolvedCwd, trimmed);
    }
  }

  const secretValues = secretEntries.map(([, v]) => v);
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...secrets,
  };

  return await new Promise<{
    ok: boolean;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    resolvedCwd: string;
    durationMs: number;
    error?: string;
  }>((resolveResult) => {
    const child = spawn("/bin/sh", ["-c", command], {
      cwd: resolvedCwd,
      env: childEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdoutBuf = "";
    let stderrBuf = "";
    let settled = false;

    const finish = (exitCode: number | null, error?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const stdout = redactSecrets(stdoutBuf, secretValues).trim();
      const stderr = redactSecrets(stderrBuf, secretValues).trim();
      resolveResult({
        ok: !error && exitCode === 0,
        exitCode,
        stdout,
        stderr,
        resolvedCwd,
        durationMs: Date.now() - started,
        ...(error ? { error: redactSecrets(error, secretValues) } : {}),
      });
    };

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(null, `Command timed out after ${COMMAND_TIMEOUT_MS / 1000}s`);
    }, COMMAND_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdoutBuf.length < MAX_OUTPUT_CHARS * 4) {
        stdoutBuf += chunk.toString("utf8");
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderrBuf.length < MAX_OUTPUT_CHARS * 4) {
        stderrBuf += chunk.toString("utf8");
      }
    });

    child.on("error", (err) => {
      finish(null, err.message);
    });

    child.on("close", (code) => {
      finish(code);
    });

    // Pipe the designated secret field to stdin (if requested), then always close stdin.
    if (stdinEnv && Object.hasOwn(secrets, stdinEnv)) {
      child.stdin.write(secrets[stdinEnv] ?? "");
    }
    child.stdin.end();
  });
}
