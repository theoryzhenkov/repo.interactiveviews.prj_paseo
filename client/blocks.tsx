import {
  copyText,
  Icon,
  Markdown,
  ScrollView,
  TextInput,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { z } from "zod";
import type {
  calloutBlockSchema,
  choicesBlockSchema,
  draftBlockSchema,
  formBlockSchema,
  kvBlockSchema,
  LeafBlock,
  metricsBlockSchema,
  reviewBlockSchema,
  tableBlockSchema,
  tabsBlockSchema,
  ViewSpec,
} from "../shared/schema";
import { GalleryView } from "./gallery";
import { FileHtmlBlock } from "./html-view";
import { SecretView } from "./secret";
import { ActionBar, Badge, fontSizes, toneColor, type ViewRenderContext } from "./theme";

type ChoicesBlock = z.output<typeof choicesBlockSchema>;
type FormBlock = z.output<typeof formBlockSchema>;
type ReviewBlock = z.output<typeof reviewBlockSchema>;
type TableBlock = z.output<typeof tableBlockSchema>;
type MetricsBlock = z.output<typeof metricsBlockSchema>;
type KvBlock = z.output<typeof kvBlockSchema>;
type CalloutBlock = z.output<typeof calloutBlockSchema>;
type DraftBlock = z.output<typeof draftBlockSchema>;
type TabsBlock = z.output<typeof tabsBlockSchema>;

function ChoicesView({ block, ctx }: { block: ChoicesBlock; ctx: ViewRenderContext }) {
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);
  const [selected, setSelected] = useState<number[]>(() => {
    const rec = block.options.findIndex((o) => o.recommended);
    return rec >= 0 ? [rec] : [];
  });
  const [otherText, setOtherText] = useState("");
  const [sentText, setSentText] = useState<string | null>(null);

  const toggle = (idx: number) => {
    setSelected((prev) => {
      if (block.multi) {
        return prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      }
      return prev.includes(idx) ? [] : [idx];
    });
  };

  const buildReply = () => {
    const chosen = selected
      .map((i) => block.options[i])
      .filter(Boolean)
      .map((o) => o?.value ?? o?.label);
    const parts: string[] = [];
    if (chosen.length === 1) {
      parts.push(chosen[0] ?? "");
    } else if (chosen.length > 1) {
      parts.push(chosen.map((c) => `- ${c}`).join("\n"));
    }
    if (otherText.trim()) {
      parts.push(chosen.length > 0 ? `Note: ${otherText.trim()}` : otherText.trim());
    }
    return parts.join("\n").trim();
  };

  const reply = buildReply();

  return (
    <View style={{ gap: 8 }}>
      {block.prompt ? (
        <Text style={{ color: theme.colors.foreground, fontSize: fs.sm }}>{block.prompt}</Text>
      ) : null}

      <View style={{ gap: 6 }}>
        {block.options.map((opt, idx) => {
          const isSelected = selected.includes(idx);
          const accent = opt.tone ? toneColor(theme, opt.tone) : theme.colors.accent;
          return (
            <Pressable
              key={`${opt.label}-${idx}`}
              accessibilityRole="button"
              onPress={() => toggle(idx)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 10,
                padding: compact ? 10 : 12,
                borderRadius: 8,
                borderWidth: isSelected ? 1.5 : 1,
                borderColor: isSelected ? accent : theme.colors.border,
                backgroundColor: isSelected ? theme.colors.surface2 : theme.colors.surface0,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View
                style={{
                  width: 18,
                  height: 18,
                  marginTop: 1,
                  borderRadius: block.multi ? 4 : 9,
                  borderWidth: 1.5,
                  borderColor: isSelected ? accent : theme.colors.border,
                  backgroundColor: isSelected ? accent : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isSelected ? (
                  <Icon name="Check" size={11} color={theme.colors.accentForeground} />
                ) : null}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                  <Text
                    style={{
                      color: theme.colors.foreground,
                      fontSize: fs.base,
                      fontWeight: "600",
                    }}
                  >
                    {opt.label}
                  </Text>
                  {opt.recommended ? <Badge text="Recommended" tone="good" theme={theme} /> : null}
                </View>
                {opt.detail ? (
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
                    {opt.detail}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {block.allowOther !== false ? (
        <TextInput
          value={otherText}
          onChangeText={setOtherText}
          placeholder="Other / extra note…"
          placeholderTextColor={theme.colors.foregroundMuted}
          style={{
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
            color: theme.colors.foreground,
            backgroundColor: theme.colors.surface0,
            fontSize: fs.sm,
          }}
        />
      ) : null}

      <ActionBar
        primaryLabel={block.submitLabel ?? "Send choice"}
        disabled={!reply || actions.sending}
        sentText={sentText}
        theme={theme}
        compact={compact}
        onPrimary={async () => {
          if (!reply) return;
          await actions.send(reply);
          setSentText(reply);
        }}
        onDraft={async () => {
          if (!reply) return;
          await actions.draft(reply);
        }}
      />
    </View>
  );
}

function FormView({ block, ctx }: { block: FormBlock; ctx: ViewRenderContext }) {
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);

  const [values, setValues] = useState<Record<string, string | string[] | boolean>>(() => {
    const initial: Record<string, string | string[] | boolean> = {};
    for (const f of block.fields) {
      if (f.kind === "choice") initial[f.id] = f.default ?? f.options[0] ?? "";
      else if (f.kind === "multi") initial[f.id] = f.default ?? [];
      else if (f.kind === "toggle") initial[f.id] = f.default ?? false;
      else initial[f.id] = f.default ?? "";
    }
    return initial;
  });
  const [sentText, setSentText] = useState<string | null>(null);

  const formatReply = () => {
    const lines: string[] = [];
    for (const f of block.fields) {
      const val = values[f.id];
      if (f.kind === "choice") {
        lines.push(`- **${f.label}:** ${String(val ?? "")}`);
      } else if (f.kind === "multi") {
        const list = Array.isArray(val) ? val : [];
        lines.push(`- **${f.label}:** ${list.length > 0 ? list.join(", ") : "None"}`);
      } else if (f.kind === "toggle") {
        lines.push(`- **${f.label}:** ${val ? "Yes" : "No"}`);
      } else {
        const str = String(val ?? "").trim();
        if (str) lines.push(`- **${f.label}:** ${str}`);
      }
    }
    return lines.join("\n");
  };

  return (
    <View style={{ gap: 12 }}>
      {block.fields.map((field) => {
        const val = values[field.id];
        return (
          <View key={field.id} style={{ gap: 6 }}>
            <View style={{ gap: 2 }}>
              <Text
                style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "600" }}
              >
                {field.label}
              </Text>
              {field.hint ? (
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
                  {field.hint}
                </Text>
              ) : null}
            </View>

            {field.kind === "choice" ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {field.options.map((opt) => {
                  const active = val === opt;
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      onPress={() => setValues((prev) => ({ ...prev, [field.id]: opt }))}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? theme.colors.accent : theme.colors.border,
                        backgroundColor: active ? theme.colors.accent : theme.colors.surface0,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? theme.colors.accentForeground : theme.colors.foreground,
                          fontSize: fs.sm,
                          fontWeight: active ? "600" : "400",
                        }}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {field.kind === "multi" ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {field.options.map((opt) => {
                  const list = Array.isArray(val) ? val : [];
                  const active = list.includes(opt);
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      onPress={() => {
                        const next = active ? list.filter((x) => x !== opt) : [...list, opt];
                        setValues((prev) => ({ ...prev, [field.id]: next }));
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? theme.colors.accent : theme.colors.border,
                        backgroundColor: active ? theme.colors.surface2 : theme.colors.surface0,
                      }}
                    >
                      <Icon
                        name={active ? "CheckSquare" : "Square"}
                        size={14}
                        color={active ? theme.colors.accent : theme.colors.foregroundMuted}
                      />
                      <Text
                        style={{
                          color: theme.colors.foreground,
                          fontSize: fs.sm,
                          fontWeight: active ? "600" : "400",
                        }}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {field.kind === "toggle" ? (
              <Pressable
                accessibilityRole="switch"
                onPress={() => setValues((prev) => ({ ...prev, [field.id]: !val }))}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  alignSelf: "flex-start",
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: val ? theme.colors.accent : theme.colors.border,
                  backgroundColor: val ? theme.colors.surface2 : theme.colors.surface0,
                }}
              >
                <View
                  style={{
                    width: 28,
                    height: 16,
                    borderRadius: 8,
                    backgroundColor: val ? theme.colors.accent : theme.colors.border,
                    padding: 2,
                    alignItems: val ? "flex-end" : "flex-start",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: theme.colors.surface0,
                    }}
                  />
                </View>
                <Text style={{ color: theme.colors.foreground, fontSize: fs.sm }}>
                  {val ? "Yes" : "No"}
                </Text>
              </Pressable>
            ) : null}

            {field.kind === "text" ? (
              <TextInput
                value={String(val ?? "")}
                onChangeText={(text) => setValues((prev) => ({ ...prev, [field.id]: text }))}
                placeholder={field.placeholder ?? "Type here…"}
                placeholderTextColor={theme.colors.foregroundMuted}
                multiline={field.multiline}
                style={{
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  minHeight: field.multiline ? 72 : undefined,
                  color: theme.colors.foreground,
                  backgroundColor: theme.colors.surface0,
                  fontSize: fs.sm,
                  textAlignVertical: field.multiline ? "top" : "center",
                }}
              />
            ) : null}
          </View>
        );
      })}

      <ActionBar
        primaryLabel={block.submitLabel ?? "Send answers"}
        disabled={actions.sending}
        sentText={sentText}
        theme={theme}
        compact={compact}
        onPrimary={async () => {
          const reply = formatReply();
          await actions.send(reply);
          setSentText(reply);
        }}
        onDraft={async () => {
          await actions.draft(formatReply());
        }}
      />
    </View>
  );
}

function statusIcon(status?: "done" | "current" | "pending" | "blocked") {
  switch (status) {
    case "done":
      return "CheckCircle2";
    case "current":
      return "CircleDot";
    case "blocked":
      return "AlertTriangle";
    default:
      return "Circle";
  }
}

function ReviewView({ block, ctx }: { block: ReviewBlock; ctx: ViewRenderContext }) {
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);
  const interactive = block.interactive !== false;

  const [decisions, setDecisions] = useState<Record<number, "approved" | "skipped">>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [openComment, setOpenComment] = useState<Record<number, boolean>>({});
  const [overallNote, setOverallNote] = useState("");
  const [sentText, setSentText] = useState<string | null>(null);

  const toggleApprove = (idx: number) => {
    setDecisions((prev) => {
      const next = { ...prev };
      if (next[idx] === "approved") {
        delete next[idx];
      } else {
        next[idx] = "approved";
      }
      return next;
    });
  };

  const toggleSkip = (idx: number) => {
    setDecisions((prev) => {
      const next = { ...prev };
      if (next[idx] === "skipped") {
        delete next[idx];
      } else {
        next[idx] = "skipped";
      }
      return next;
    });
  };

  const approvedCount = block.items.filter((_, idx) => decisions[idx] === "approved").length;
  const skippedCount = block.items.filter((_, idx) => decisions[idx] === "skipped").length;
  const hasComments =
    Object.values(comments).some((c) => c.trim().length > 0) || overallNote.trim().length > 0;
  const hasChanges = approvedCount > 0 || skippedCount > 0 || hasComments;

  const formatReply = (approveAll = false) => {
    if (approveAll) {
      const lines = [`Approved all items${block.title ? ` (${block.title})` : ""}. Proceed.`];
      block.items.forEach((item, idx) => {
        const note = comments[idx]?.trim();
        if (note) lines.push(`- **Comment** on "${item.title}": ${note}`);
      });
      if (overallNote.trim()) lines.push(`Note: ${overallNote.trim()}`);
      return lines.join("\n");
    }

    const lines: string[] = [];
    if (block.title) lines.push(`Feedback on **${block.title}**:`);

    if (approvedCount > 0) {
      block.items.forEach((item, idx) => {
        const state = decisions[idx];
        const note = comments[idx]?.trim();
        if (state === "approved") {
          lines.push(`- **Approve** "${item.title}"${note ? ` — ${note}` : ""}`);
        } else if (state === "skipped") {
          lines.push(`- **Skip** "${item.title}"${note ? ` — ${note}` : ""}`);
        } else if (note) {
          lines.push(`- **Comment** on "${item.title}": ${note}`);
        }
      });
    } else {
      block.items.forEach((item, idx) => {
        const state = decisions[idx];
        const note = comments[idx]?.trim();
        if (state === "skipped") {
          lines.push(`- **Skip** "${item.title}"${note ? ` — ${note}` : ""}`);
        } else if (note) {
          lines.push(`- **Comment** on "${item.title}": ${note}`);
        }
      });
      if (skippedCount > 0) {
        const keptCount = block.items.length - skippedCount;
        lines.push(`- Proceed with the remaining ${keptCount}/${block.items.length} items.`);
      } else if (lines.length <= (block.title ? 1 : 0)) {
        lines.push("Approved all items. Proceed.");
      }
    }

    if (overallNote.trim()) {
      lines.push(`Note: ${overallNote.trim()}`);
    }
    return lines.join("\n");
  };

  const primaryLabel =
    approvedCount > 0
      ? (block.submitLabel ?? `Send selected (${approvedCount}/${block.items.length})`)
      : hasChanges
        ? (block.submitLabel ?? "Send feedback")
        : (block.approveLabel ?? "Approve all");

  const showSecondaryApproveAll =
    approvedCount > 0 && approvedCount < block.items.length && skippedCount === 0;

  return (
    <View style={{ gap: 8 }}>
      {block.items.map((item, idx) => {
        const state = decisions[idx];
        const isApproved = state === "approved";
        const isSkipped = state === "skipped";
        const note = comments[idx] ?? "";
        const showingComment = Boolean(openComment[idx] || note.length > 0);
        const iconColor =
          item.status === "done"
            ? theme.colors.statusSuccess
            : item.status === "blocked"
              ? theme.colors.statusDanger
              : item.status === "current"
                ? theme.colors.accent
                : theme.colors.foregroundMuted;

        const rowBody = (
          <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            {interactive ? (
              <View
                style={{
                  width: 18,
                  height: 18,
                  marginTop: 1,
                  borderRadius: 9,
                  borderWidth: 1.5,
                  borderColor: isApproved
                    ? theme.colors.statusSuccess
                    : isSkipped
                      ? theme.colors.statusWarning
                      : theme.colors.border,
                  backgroundColor: isApproved ? theme.colors.statusSuccess : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isApproved ? (
                  <Icon name="Check" size={11} color={theme.colors.accentForeground} />
                ) : isSkipped ? (
                  <Icon name="X" size={11} color={theme.colors.statusWarning} />
                ) : null}
              </View>
            ) : (
              <View style={{ marginTop: 2 }}>
                <Icon name={statusIcon(item.status)} size={15} color={iconColor} />
              </View>
            )}

            <View style={{ flex: 1, gap: 3 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 }}
              >
                <Text
                  style={{
                    color: theme.colors.foreground,
                    fontSize: fs.sm,
                    fontWeight: "600",
                    textDecorationLine: isSkipped ? "line-through" : "none",
                  }}
                >
                  {item.title}
                </Text>
                {item.badge ? (
                  <Badge text={item.badge} tone={item.tone ?? "neutral"} theme={theme} />
                ) : null}
              </View>
              {item.detail ? (
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
                  {item.detail}
                </Text>
              ) : null}
              {item.meta ? (
                <Text
                  selectable
                  style={{
                    color: theme.colors.foregroundMuted,
                    fontSize: fs.xs,
                    fontFamily: "monospace",
                  }}
                >
                  {item.meta}
                </Text>
              ) : null}
            </View>
          </View>
        );

        return (
          <View
            key={item.id ?? `${item.title}-${idx}`}
            style={{
              padding: compact ? 10 : 11,
              borderRadius: 8,
              borderWidth: isApproved ? 1.5 : 1,
              borderColor: isApproved ? theme.colors.statusSuccess : theme.colors.border,
              backgroundColor: isApproved ? theme.colors.surface2 : theme.colors.surface0,
              opacity: isSkipped ? 0.55 : 1,
              gap: 6,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              {interactive ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isApproved }}
                  onPress={() => toggleApprove(idx)}
                  style={({ pressed }) => ({
                    flex: 1,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  {rowBody}
                </Pressable>
              ) : (
                rowBody
              )}

              {interactive ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isSkipped ? "Restore item" : "Skip item"}
                    onPress={() => toggleSkip(idx)}
                    style={{
                      paddingHorizontal: 7,
                      paddingVertical: 4,
                      borderRadius: 6,
                      borderWidth: 1,
                      borderColor: isSkipped ? theme.colors.statusWarning : theme.colors.border,
                      backgroundColor: theme.colors.surface2,
                    }}
                  >
                    <Text
                      style={{
                        color: isSkipped
                          ? theme.colors.statusWarning
                          : theme.colors.foregroundMuted,
                        fontSize: fs.xs,
                      }}
                    >
                      {isSkipped ? "Skipped" : "Skip"}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Comment on item"
                    onPress={() =>
                      setOpenComment((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    style={{
                      padding: 5,
                      borderRadius: 6,
                      backgroundColor: showingComment
                        ? theme.colors.surface2
                        : "transparent",
                    }}
                  >
                    <Icon
                      name="MessageSquare"
                      size={13}
                      color={
                        note.trim() ? theme.colors.accent : theme.colors.foregroundMuted
                      }
                    />
                  </Pressable>
                </View>
              ) : null}
            </View>

            {interactive && showingComment ? (
              <TextInput
                value={note}
                onChangeText={(text) => setComments((prev) => ({ ...prev, [idx]: text }))}
                placeholder="Comment on this item…"
                placeholderTextColor={theme.colors.foregroundMuted}
                style={{
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 6,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  color: theme.colors.foreground,
                  backgroundColor: theme.colors.surface1,
                  fontSize: fs.xs,
                }}
              />
            ) : null}
          </View>
        );
      })}

      {interactive ? (
        <View style={{ gap: 6 }}>
          <TextInput
            value={overallNote}
            onChangeText={setOverallNote}
            placeholder="Overall note (optional)…"
            placeholderTextColor={theme.colors.foregroundMuted}
            style={{
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 8,
              color: theme.colors.foreground,
              backgroundColor: theme.colors.surface0,
              fontSize: fs.sm,
            }}
          />
          <ActionBar
            primaryLabel={primaryLabel}
            secondaryLabel={showSecondaryApproveAll ? (block.approveLabel ?? "Approve all") : undefined}
            disabled={actions.sending}
            sentText={sentText}
            theme={theme}
            compact={compact}
            onPrimary={async () => {
              const reply = formatReply(!hasChanges);
              await actions.send(reply);
              setSentText(reply);
            }}
            onSecondary={
              showSecondaryApproveAll
                ? async () => {
                    const reply = formatReply(true);
                    await actions.send(reply);
                    setSentText(reply);
                  }
                : undefined
            }
            onDraft={async () => {
              await actions.draft(formatReply(!hasChanges));
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function TableView({ block, ctx }: { block: TableBlock; ctx: ViewRenderContext }) {
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [sentText, setSentText] = useState<string | null>(null);

  const cellText = (cell: TableBlock["rows"][number][number] | undefined) =>
    cell === undefined ? "" : typeof cell === "object" ? cell.text : String(cell);

  // Compute shared column weights/widths across header + all rows so header and
  // body columns stay locked together instead of drifting by intrinsic text width.
  const colWeights = block.columns.map((col, ci) => {
    let maxLen = col.length;
    for (const row of block.rows) {
      const len = cellText(row[ci]).length;
      if (len > maxLen) maxLen = len;
    }
    const clamped = Math.max(8, Math.min(72, maxLen));
    return Math.round(Math.sqrt(clamped) * 10) / 10;
  });

  const useHorizontalScroll = compact || block.columns.length > 5;
  const colFixedWidths = colWeights.map((w) => Math.round(Math.max(105, Math.min(260, w * 30))));

  const cellTrackStyle = (ci: number) =>
    useHorizontalScroll
      ? {
          width: colFixedWidths[ci],
          flexGrow: colWeights[ci],
          flexShrink: 0,
          paddingHorizontal: 10,
          paddingVertical: 8,
        }
      : {
          flexGrow: colWeights[ci],
          flexShrink: 1,
          flexBasis: 0,
          minWidth: 0,
          paddingHorizontal: 10,
          paddingVertical: 8,
        };

  const selectedSummary =
    selectedRow !== null && block.rows[selectedRow]
      ? block.rows[selectedRow]
          .map((cell, i) => `${block.columns[i] ?? `Col ${i + 1}`}: ${cellText(cell)}`)
          .join(" | ")
      : "";

  const tableContent = (
    <View
      style={{
        width: "100%",
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 8,
        overflow: "hidden",
        backgroundColor: theme.colors.surface0,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          width: "100%",
          backgroundColor: theme.colors.surface2,
          borderBottomWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        {block.columns.map((col, ci) => (
          <View key={`${col}-${ci}`} style={cellTrackStyle(ci)}>
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: fs.xs,
                fontWeight: "600",
              }}
            >
              {col}
            </Text>
          </View>
        ))}
      </View>

      {block.rows.map((row, ri) => {
        const isSelected = selectedRow === ri;
        const RowContainer = block.selectable ? Pressable : View;
        return (
          <RowContainer
            key={ri}
            onPress={block.selectable ? () => setSelectedRow(isSelected ? null : ri) : undefined}
            style={{
              flexDirection: "row",
              width: "100%",
              borderTopWidth: ri > 0 ? 1 : 0,
              borderColor: theme.colors.border,
              backgroundColor: isSelected ? theme.colors.surface2 : "transparent",
            }}
          >
            {block.columns.map((_, ci) => {
              const cell = row[ci];
              return (
                <View
                  key={ci}
                  style={{
                    ...cellTrackStyle(ci),
                    justifyContent: "center",
                  }}
                >
                  {cell && typeof cell === "object" ? (
                    <Badge text={cell.text} tone={cell.tone ?? "neutral"} theme={theme} />
                  ) : (
                    <Text
                      selectable
                      style={{ color: theme.colors.foreground, fontSize: fs.sm }}
                    >
                      {cell === undefined ? "" : String(cell)}
                    </Text>
                  )}
                </View>
              );
            })}
          </RowContainer>
        );
      })}
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      {useHorizontalScroll ? (
        <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ minWidth: "100%" }}>
          {tableContent}
        </ScrollView>
      ) : (
        tableContent
      )}

      {block.selectable ? (
        <ActionBar
          primaryLabel={block.submitLabel ?? "Pick selected row"}
          disabled={selectedRow === null || actions.sending}
          sentText={sentText}
          theme={theme}
          compact={compact}
          onPrimary={async () => {
            if (!selectedSummary) return;
            await actions.send(`Selected: ${selectedSummary}`);
            setSentText(selectedSummary);
          }}
          onDraft={async () => {
            if (!selectedSummary) return;
            await actions.draft(`Selected: ${selectedSummary}`);
          }}
        />
      ) : null}
    </View>
  );
}

function MetricsView({ block, ctx }: { block: MetricsBlock; ctx: ViewRenderContext }) {
  const { theme } = ctx;
  const fs = fontSizes(theme);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {block.items.map((m, idx) => (
        <View
          key={`${m.label}-${idx}`}
          style={{
            flexGrow: 1,
            minWidth: 115,
            padding: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
            gap: 2,
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>{m.label}</Text>
          <Text
            style={{
              color: m.tone ? toneColor(theme, m.tone) : theme.colors.foreground,
              fontSize: fs.lg,
              fontWeight: "700",
            }}
          >
            {String(m.value)}
          </Text>
          {m.note ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>{m.note}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function KvView({ block, ctx }: { block: KvBlock; ctx: ViewRenderContext }) {
  const { theme } = ctx;
  const fs = fontSizes(theme);
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: 8,
        backgroundColor: theme.colors.surface0,
        overflow: "hidden",
      }}
    >
      {block.items.map((item, idx) => (
        <View
          key={`${item.label}-${idx}`}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderTopWidth: idx > 0 ? 1 : 0,
            borderColor: theme.colors.border,
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
            {item.label}
          </Text>
          <Text
            selectable
            style={{
              color: item.tone ? toneColor(theme, item.tone) : theme.colors.foreground,
              fontSize: fs.sm,
              fontWeight: "500",
              flexShrink: 1,
              textAlign: "right",
            }}
          >
            {String(item.value)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function CalloutView({ block, ctx }: { block: CalloutBlock; ctx: ViewRenderContext }) {
  const { theme } = ctx;
  const fs = fontSizes(theme);
  const color = toneColor(theme, block.tone ?? "info");
  const iconName =
    block.tone === "good"
      ? "CheckCircle2"
      : block.tone === "warn"
        ? "AlertTriangle"
        : block.tone === "bad"
          ? "AlertCircle"
          : "Info";
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 10,
        padding: 10,
        borderRadius: 8,
        borderLeftWidth: 3,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderLeftColor: color,
        backgroundColor: theme.colors.surface0,
      }}
    >
      <View style={{ marginTop: 2 }}>
        <Icon name={iconName} size={15} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        {block.title ? (
          <Text style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "600" }}>
            {block.title}
          </Text>
        ) : null}
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>{block.text}</Text>
      </View>
    </View>
  );
}

function DraftView({ block, ctx }: { block: DraftBlock; ctx: ViewRenderContext }) {
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(block.content);
  const [sentText, setSentText] = useState<string | null>(null);

  const edited = text !== block.content;

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 6 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setEditing((e) => !e)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Icon name={editing ? "Eye" : "Pencil"} size={12} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
            {editing ? "Preview" : "Edit"}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            try {
              await copyText(text);
              toast.show("Copied draft", { variant: "success" });
            } catch {
              toast.error("Could not copy draft");
            }
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Icon name="Copy" size={12} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>Copy</Text>
        </Pressable>
      </View>

      {editing ? (
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          style={{
            borderWidth: 1,
            borderColor: theme.colors.border,
            borderRadius: 8,
            padding: 10,
            minHeight: 110,
            color: theme.colors.foreground,
            backgroundColor: theme.colors.surface0,
            fontSize: fs.sm,
            textAlignVertical: "top",
          }}
        />
      ) : (
        <View
          style={{
            padding: 12,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
          }}
        >
          <Markdown>{text}</Markdown>
        </View>
      )}

      <ActionBar
        primaryLabel={edited ? "Send edited draft" : (block.approveLabel ?? "Looks good")}
        disabled={actions.sending}
        sentText={sentText}
        theme={theme}
        compact={compact}
        onPrimary={async () => {
          const reply = edited
            ? `Use this edited version:\n\n${text}`
            : (block.approveReply ?? "Approved draft. Go ahead.");
          await actions.send(reply);
          setSentText(edited ? "Sent edited draft" : reply);
        }}
        onDraft={async () => {
          await actions.draft(edited ? text : (block.approveReply ?? "Approved draft. Go ahead."));
        }}
      />
    </View>
  );
}

export function LeafBlockRenderer({ block, ctx }: { block: LeafBlock; ctx: ViewRenderContext }) {
  switch (block.type) {
    case "choices":
      return <ChoicesView block={block} ctx={ctx} />;
    case "form":
      return <FormView block={block} ctx={ctx} />;
    case "review":
      return <ReviewView block={block} ctx={ctx} />;
    case "gallery":
      return <GalleryView block={block} ctx={ctx} />;
    case "table":
      return <TableView block={block} ctx={ctx} />;
    case "metrics":
      return <MetricsView block={block} ctx={ctx} />;
    case "kv":
      return <KvView block={block} ctx={ctx} />;
    case "callout":
      return <CalloutView block={block} ctx={ctx} />;
    case "draft":
      return <DraftView block={block} ctx={ctx} />;
    case "markdown":
      return <Markdown>{block.content}</Markdown>;
    case "secret":
      return <SecretView block={block} ctx={ctx} />;
    case "html":
      return <FileHtmlBlock block={block} ctx={ctx} />;
  }
}

function TabsView({ block, ctx }: { block: TabsBlock; ctx: ViewRenderContext }) {
  const { theme } = ctx;
  const fs = fontSizes(theme);
  const [active, setActive] = useState(0);
  const current = block.tabs[active] ?? block.tabs[0];

  return (
    <View style={{ gap: 10 }}>
      <ScrollView horizontal style={{ flexGrow: 0 }}>
        <View
          style={{
            flexDirection: "row",
            gap: 6,
            borderBottomWidth: 1,
            borderColor: theme.colors.border,
            paddingBottom: 8,
          }}
        >
          {block.tabs.map((tab, idx) => {
            const isSelected = idx === active;
            return (
              <Pressable
                key={`${tab.label}-${idx}`}
                accessibilityRole="tab"
                onPress={() => setActive(idx)}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 7,
                  backgroundColor: isSelected ? theme.colors.accent : theme.colors.surface2,
                }}
              >
                <Text
                  style={{
                    color: isSelected ? theme.colors.accentForeground : theme.colors.foreground,
                    fontSize: fs.sm,
                    fontWeight: isSelected ? "600" : "400",
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {current ? (
        <View style={{ gap: 10 }}>
          {current.markdown ? <Markdown>{current.markdown}</Markdown> : null}
          {current.blocks?.map((child, idx) => (
            <View key={idx} style={{ gap: 4 }}>
              {"title" in child && child.title ? (
                <Text
                  style={{
                    color: theme.colors.foreground,
                    fontSize: fs.sm,
                    fontWeight: "600",
                  }}
                >
                  {child.title}
                </Text>
              ) : null}
              <LeafBlockRenderer block={child} ctx={ctx} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function ViewSpecRenderer({ spec, ctx }: { spec: ViewSpec; ctx: ViewRenderContext }) {
  const fs = fontSizes(ctx.theme);
  if (spec.type === "tabs") {
    return <TabsView block={spec} ctx={ctx} />;
  }
  if (spec.type === "card") {
    return (
      <View style={{ gap: 12 }}>
        {spec.blocks.map((child, idx) => (
          <View key={idx} style={{ gap: 6 }}>
            {"title" in child && child.title && child.type !== "callout" ? (
              <Text
                style={{
                  color: ctx.theme.colors.foreground,
                  fontSize: fs.sm,
                  fontWeight: "600",
                }}
              >
                {child.title}
              </Text>
            ) : null}
            {child.type === "tabs" ? (
              <TabsView block={child} ctx={ctx} />
            ) : (
              <LeafBlockRenderer block={child} ctx={ctx} />
            )}
          </View>
        ))}
      </View>
    );
  }
  return <LeafBlockRenderer block={spec} ctx={ctx} />;
}
