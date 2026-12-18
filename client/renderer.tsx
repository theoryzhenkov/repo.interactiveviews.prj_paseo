import {
  type PluginTimelineItemProps,
  useAgent,
  useComposers,
  usePaseo,
} from "@getpaseo/plugin/client";
import { Icon, Markdown, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { type TimelinePayload, type ViewSpec, viewSpecSchema } from "../shared/schema";
import { ViewSpecRenderer } from "./blocks";
import { HtmlViewCard } from "./html-view";
import { CardShell, fontSizes, type ViewRenderContext } from "./theme";

function parseSpec(raw: string): { spec: ViewSpec } | { error: string } {
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = viewSpecSchema.safeParse(parsed);
    if (result.success) {
      return { spec: result.data };
    }
    const issue = result.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return { error: `${path}${issue?.message ?? "Invalid view schema"}` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Invalid JSON" };
  }
}

function IviewBlockCard({
  raw,
  streaming,
  ctx,
}: {
  raw: string;
  streaming: boolean;
  ctx: ViewRenderContext;
}) {
  const { theme, compact } = ctx;
  const fs = fontSizes(theme);
  const [showRaw, setShowRaw] = useState(false);

  const parsed = useMemo(() => (streaming ? null : parseSpec(raw)), [raw, streaming]);

  if (streaming) {
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <Icon name="LayoutGrid" size={15} color={theme.colors.foregroundMuted} />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
          Rendering interactive view…
        </Text>
      </View>
    );
  }

  if (!parsed || "error" in parsed) {
    return (
      <View
        style={{
          padding: 10,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: theme.colors.statusWarning,
          backgroundColor: theme.colors.surface1,
          gap: 8,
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
            <Icon name="AlertTriangle" size={14} color={theme.colors.statusWarning} />
            <Text
              style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, flex: 1 }}
              numberOfLines={2}
            >
              Interactive view fallback ({parsed?.error ?? "invalid"})
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowRaw((s) => !s)}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 6,
              backgroundColor: theme.colors.surface2,
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
              {showRaw ? "Hide JSON" : "Show JSON"}
            </Text>
          </Pressable>
        </View>
        {showRaw ? (
          <Text
            selectable
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: fs.code,
              fontFamily: "monospace",
            }}
          >
            {raw}
          </Text>
        ) : null}
      </View>
    );
  }

  const { spec } = parsed;
  const title = "title" in spec && spec.type !== "callout" ? spec.title : undefined;
  const subtitle = "subtitle" in spec ? spec.subtitle : undefined;

  return (
    <CardShell
      title={title}
      subtitle={subtitle}
      theme={theme}
      compact={compact}
      rightSlot={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showRaw ? "Show interactive view" : "Inspect raw JSON"}
          onPress={() => setShowRaw((s) => !s)}
          style={{
            paddingHorizontal: 6,
            paddingVertical: 3,
            borderRadius: 5,
            backgroundColor: showRaw ? theme.colors.surface2 : "transparent",
          }}
        >
          <Icon name={showRaw ? "Eye" : "Code"} size={13} color={theme.colors.foregroundMuted} />
        </Pressable>
      }
    >
      {showRaw ? (
        <View
          style={{
            padding: 10,
            borderRadius: 8,
            backgroundColor: theme.colors.surface0,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text
            selectable
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: fs.code,
              fontFamily: "monospace",
            }}
          >
            {raw}
          </Text>
        </View>
      ) : (
        <ViewSpecRenderer spec={spec} ctx={ctx} />
      )}
    </CardShell>
  );
}

export type OpenHtmlPanelFn = (input: {
  workspaceId: string;
  agentId: string;
  path: string;
  title?: string;
}) => void;

export function createInteractiveMessageRenderer(openPanel?: OpenHtmlPanelFn) {
  return function InteractiveMessageRenderer({
    agentId,
    item,
    theme,
    layout,
  }: PluginTimelineItemProps<TimelinePayload>) {
    const paseo = usePaseo();
    const toast = useToast();
    const composers = useComposers({ agentId });
    const workspaceId = useAgent(agentId, (agent) => agent.workspaceId);
    const [sending, setSending] = useState(false);

    const send = useCallback(
      async (text: string) => {
        const clean = text.trim();
        if (!clean) return;
        setSending(true);
        try {
          try {
            await paseo.agents.ref(agentId).send(clean, { activeTurnBehavior: "queue" });
          } catch {
            await paseo.agents.ref(agentId).send(clean);
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Failed to send reply");
        } finally {
          setSending(false);
        }
      },
      [agentId, paseo, toast],
    );

    const draft = useCallback(
      async (text: string) => {
        const clean = text.trim();
        if (!clean) return;
        const composer = composers[0];
        if (!composer) {
          toast.error("Composer is not available right now");
          return;
        }
        const prefix = composer.prompt.trim().length > 0 ? "\n\n" : "";
        composer.insertText(`${prefix}${clean}`);
        try {
          await composer.focus();
        } catch {
          // Focus may fail on compact sheets; text is already inserted.
        }
        toast.show("Added to composer", { variant: "info" });
      },
      [composers, toast],
    );

    const openHtmlPanel = useCallback(
      (path: string, title?: string) => {
        if (!openPanel || !workspaceId) {
          toast.error("Side panel is not available for this workspace");
          return;
        }
        try {
          openPanel({ workspaceId, agentId, path, title });
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Could not open side panel");
        }
      },
      [agentId, toast, workspaceId],
    );

    const ctx = useMemo<ViewRenderContext>(
      () => ({
        agentId,
        theme,
        compact: layout.compact,
        actions: {
          send,
          draft,
          openHtmlPanel: openPanel && workspaceId ? openHtmlPanel : undefined,
          sending,
        },
      }),
      [agentId, theme, layout.compact, send, draft, openHtmlPanel, workspaceId, sending],
    );

    return (
      <View style={{ gap: 10 }}>
        {item.data.segments.map((seg, idx) => {
          if (seg.kind === "markdown") {
            return <Markdown key={`md-${idx}`}>{seg.text}</Markdown>;
          }
          if (seg.kind === "html") {
            return (
              <HtmlViewCard
                key={`html-${idx}`}
                title={seg.title}
                html={seg.html}
                streaming={seg.streaming}
                ctx={ctx}
              />
            );
          }
          return (
            <IviewBlockCard
              key={`iview-${idx}`}
              raw={seg.raw}
              streaming={seg.streaming}
              ctx={ctx}
            />
          );
        })}
      </View>
    );
  };
}
