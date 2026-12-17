import { useRpc } from "@getpaseo/plugin/client";
import { Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { z } from "zod";
import { runSecretCommandRpc, type secretBlockSchema } from "../shared/schema";
import { Badge, fontSizes, type ViewRenderContext } from "./theme";

type SecretBlock = z.output<typeof secretBlockSchema>;

interface RunOutcome {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  resolvedCwd?: string;
  durationMs: number;
  error?: string;
  fieldSummary: string;
  commandRun: string;
}

export function SecretView({ block, ctx }: { block: SecretBlock; ctx: ViewRenderContext }) {
  const { theme, compact, agentId, actions } = ctx;
  const fs = fontSizes(theme);
  const toast = useToast();
  const runSecret = useRpc(runSecretCommandRpc);

  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(block.fields.map((f) => [f.env, ""])),
  );
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [command, setCommand] = useState(block.command);
  const [editingCmd, setEditingCmd] = useState(false);
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [notified, setNotified] = useState(false);

  const missingRequired = block.fields.some(
    (f) => f.required !== false && !(values[f.env] ?? "").length,
  );

  const formatReceipt = (res: RunOutcome) => {
    const lines = [
      res.ok
        ? `Secret command succeeded (exit 0, ${res.durationMs}ms).`
        : `Secret command failed (exit ${res.exitCode ?? "error"}, ${res.durationMs}ms).`,
      `- Provided env vars: ${res.fieldSummary}`,
    ];
    if (res.resolvedCwd) lines.push(`- Working dir: \`${res.resolvedCwd}\``);
    if (res.error) lines.push(`- Error: ${res.error}`);
    if (res.stdout) lines.push(`- stdout (redacted):\n\`\`\`\n${res.stdout}\n\`\`\``);
    if (res.stderr) lines.push(`- stderr (redacted):\n\`\`\`\n${res.stderr}\n\`\`\``);
    return lines.join("\n");
  };

  const handleRun = async () => {
    if (missingRequired || running || !command.trim()) return;
    setRunning(true);
    setNotified(false);
    const snapshot = { ...values };
    const fieldSummary = block.fields
      .map((f) => `${f.env} (${(snapshot[f.env] ?? "").length} chars)`)
      .join(", ");

    try {
      const result = await runSecret({
        agentId,
        command: command.trim(),
        ...(block.cwd ? { cwd: block.cwd } : {}),
        secrets: snapshot,
        ...(block.stdinEnv ? { stdinEnv: block.stdinEnv } : {}),
      });

      const nextOutcome: RunOutcome = {
        ...result,
        fieldSummary,
        commandRun: command.trim(),
      };
      setOutcome(nextOutcome);

      if (result.ok) {
        // Wipe secret inputs from UI memory immediately on success.
        setValues(Object.fromEntries(block.fields.map((f) => [f.env, ""])));
        setRevealed({});
        toast.show("Secret command succeeded", { variant: "success" });
        await actions.send(formatReceipt(nextOutcome));
        setNotified(true);
      } else {
        toast.error(result.error ?? `Command exited with code ${result.exitCode ?? "unknown"}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to run secret command");
    } finally {
      setRunning(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          paddingHorizontal: 10,
          paddingVertical: 7,
          borderRadius: 7,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface0,
        }}
      >
        <Icon name="Lock" size={14} color={theme.colors.statusSuccess} />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, flex: 1 }}>
          Blind secret submission — values pass directly to the local daemon via env/stdin and never
          enter chat or LLM context.
        </Text>
      </View>

      {block.description ? (
        <Text style={{ color: theme.colors.foreground, fontSize: fs.sm }}>{block.description}</Text>
      ) : null}

      <View style={{ gap: 10 }}>
        {block.fields.map((field) => {
          const isRevealed = Boolean(revealed[field.env]);
          const isStdin = block.stdinEnv === field.env;
          return (
            <View key={field.env} style={{ gap: 5 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                <Text
                  style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "600" }}
                >
                  {field.label}
                </Text>
                <Badge text={`$${field.env}`} tone="info" theme={theme} />
                {isStdin ? <Badge text="stdin" tone="neutral" theme={theme} /> : null}
                {field.required === false ? (
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
                    optional
                  </Text>
                ) : null}
              </View>

              {field.hint ? (
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
                  {field.hint}
                </Text>
              ) : null}

              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <TextInput
                  value={values[field.env] ?? ""}
                  onChangeText={(text) => setValues((prev) => ({ ...prev, [field.env]: text }))}
                  placeholder={field.placeholder ?? `Paste ${field.label}…`}
                  placeholderTextColor={theme.colors.foregroundMuted}
                  secureTextEntry={!field.multiline && !isRevealed}
                  multiline={field.multiline}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    minHeight: field.multiline ? 76 : undefined,
                    color: theme.colors.foreground,
                    backgroundColor: theme.colors.surface0,
                    fontSize: fs.sm,
                    fontFamily: "monospace",
                    textAlignVertical: field.multiline ? "top" : "center",
                  }}
                />
                {!field.multiline ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isRevealed ? "Hide secret" : "Reveal secret"}
                    onPress={() => setRevealed((prev) => ({ ...prev, [field.env]: !isRevealed }))}
                    style={{
                      padding: 9,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                      backgroundColor: theme.colors.surface2,
                    }}
                  >
                    <Icon
                      name={isRevealed ? "EyeOff" : "Eye"}
                      size={15}
                      color={theme.colors.foregroundMuted}
                    />
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      <View
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface0,
          padding: 10,
          gap: 6,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
            <Icon name="Terminal" size={13} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, fontWeight: "600" }}>
              Command to run{block.cwd ? ` (in ${block.cwd})` : ""}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditingCmd((e) => !e)}
            style={{
              paddingHorizontal: 7,
              paddingVertical: 3,
              borderRadius: 5,
              backgroundColor: theme.colors.surface2,
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
              {editingCmd ? "Done" : "Edit"}
            </Text>
          </Pressable>
        </View>

        {editingCmd ? (
          <TextInput
            value={command}
            onChangeText={setCommand}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 6,
              padding: 8,
              color: theme.colors.foreground,
              backgroundColor: theme.colors.surface1,
              fontSize: fs.code,
              fontFamily: "monospace",
            }}
          />
        ) : (
          <Text
            selectable
            style={{
              color: theme.colors.foreground,
              fontSize: fs.code,
              fontFamily: "monospace",
            }}
          >
            {command}
          </Text>
        )}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          disabled={missingRequired || running || !command.trim()}
          onPress={() => void handleRun()}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: compact ? 12 : 14,
            paddingVertical: 8,
            borderRadius: 8,
            backgroundColor: theme.colors.accent,
            opacity: missingRequired || running || !command.trim() ? 0.45 : pressed ? 0.8 : 1,
          })}
        >
          <Icon name="ShieldCheck" size={14} color={theme.colors.accentForeground} />
          <Text
            style={{
              color: theme.colors.accentForeground,
              fontSize: fs.sm,
              fontWeight: "600",
            }}
          >
            {running ? "Running…" : (block.submitLabel ?? "Approve & run")}
          </Text>
        </Pressable>

        {outcome && !outcome.ok && !notified ? (
          <Pressable
            accessibilityRole="button"
            disabled={actions.sending}
            onPress={async () => {
              await actions.send(formatReceipt(outcome));
              setNotified(true);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 11,
              paddingVertical: 8,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface2,
              opacity: actions.sending ? 0.45 : pressed ? 0.8 : 1,
            })}
          >
            <Icon name="Send" size={13} color={theme.colors.foreground} />
            <Text style={{ color: theme.colors.foreground, fontSize: fs.sm }}>
              Report error to agent
            </Text>
          </Pressable>
        ) : null}
      </View>

      {outcome ? (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: outcome.ok ? theme.colors.statusSuccess : theme.colors.statusDanger,
            backgroundColor: theme.colors.surface0,
            gap: 6,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon
              name={outcome.ok ? "CheckCircle2" : "AlertCircle"}
              size={14}
              color={outcome.ok ? theme.colors.statusSuccess : theme.colors.statusDanger}
            />
            <Text
              style={{
                color: theme.colors.foreground,
                fontSize: fs.xs,
                fontWeight: "600",
              }}
            >
              {outcome.ok
                ? `Done (exit 0 · ${outcome.durationMs}ms)${notified ? " · receipt sent to agent" : ""}`
                : `Failed (exit ${outcome.exitCode ?? "error"} · ${outcome.durationMs}ms)`}
            </Text>
          </View>
          {outcome.error ? (
            <Text selectable style={{ color: theme.colors.statusDanger, fontSize: fs.xs }}>
              {outcome.error}
            </Text>
          ) : null}
          {outcome.stdout ? (
            <Text
              selectable
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: fs.code,
                fontFamily: "monospace",
              }}
            >
              {outcome.stdout}
            </Text>
          ) : null}
          {outcome.stderr ? (
            <Text
              selectable
              style={{
                color: theme.colors.statusWarning,
                fontSize: fs.code,
                fontFamily: "monospace",
              }}
            >
              {outcome.stderr}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
