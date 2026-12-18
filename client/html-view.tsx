import { useRpc, useSubscription } from "@getpaseo/plugin/client";
import { HtmlFrame, type HtmlFrameHandle, Icon } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { z } from "zod";
import {
  basenameOf,
  formatActionPrompt,
  type HtmlBridgeMeta,
  injectPaseoBridge,
  parseInboundHtmlMessage,
} from "../shared/html-bridge";
import {
  type htmlBlockSchema,
  readHtmlRpc,
  watchHtmlSubscription,
} from "../shared/schema";
import { CardShell, fontSizes, type ViewRenderContext } from "./theme";

type HtmlBlock = z.infer<typeof htmlBlockSchema>;

function formatTime(ms?: number): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function HtmlViewCard({
  title,
  html,
  streaming,
  ctx,
}: {
  title?: string;
  html: string;
  streaming: boolean;
  ctx: ViewRenderContext;
}) {
  const { theme, compact, actions, agentId } = ctx;
  const fs = fontSizes(theme);
  const frameRef = useRef<HtmlFrameHandle>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [lastSent, setLastSent] = useState<string | null>(null);

  const meta = useMemo<HtmlBridgeMeta>(
    () => ({
      hosted: true,
      version: 1,
      mode: "inline",
      agentId,
      title,
    }),
    [agentId, title],
  );

  const bridgedHtml = useMemo(
    () => (streaming ? "" : injectPaseoBridge(html, meta)),
    [html, meta, streaming],
  );

  const postInit = useCallback(() => {
    frameRef.current?.postMessage({ type: "paseo:init", ...meta });
  }, [meta]);

  const handleMessage = useCallback(
    (message: unknown) => {
      const parsed = parseInboundHtmlMessage(message);
      if (!parsed) return;
      if (parsed.kind === "ready") {
        postInit();
        return;
      }
      if (parsed.kind === "send") {
        setLastSent(parsed.text);
        void actions.send(parsed.text);
        return;
      }
      if (parsed.kind === "draft") {
        void actions.draft(parsed.text);
        return;
      }
      if (parsed.kind === "action") {
        const prompt = formatActionPrompt(parsed, { title });
        setLastSent(parsed.label ? `${parsed.id}: ${parsed.label}` : parsed.id);
        void actions.send(prompt);
      }
    },
    [actions, postInit, title],
  );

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
        <Icon name="Code" size={15} color={theme.colors.foregroundMuted} />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
          {title ? `Building "${title}"…` : "Building interactive canvas…"}
        </Text>
      </View>
    );
  }

  return (
    <CardShell
      title={title ?? "Interactive Preview"}
      theme={theme}
      compact={compact}
      rightSlot={
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowSource((prev) => !prev)}
          style={{
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
            {showSource ? "View" : "HTML"}
          </Text>
        </Pressable>
      }
    >
      {showSource ? (
        <ScrollView
          style={{
            maxHeight: 360,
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
            {html}
          </Text>
        </ScrollView>
      ) : (
        <View
          style={{
            borderRadius: 8,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
          }}
        >
          <HtmlFrame
            ref={frameRef}
            html={bridgedHtml}
            autoHeight={{ min: 100, max: 900 }}
            onLoad={postInit}
            onMessage={handleMessage}
            onError={(ev) => setErrorMsg(`${ev.type}: ${ev.message}`)}
          />
        </View>
      )}
      {lastSent ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="Check" size={12} color={theme.colors.statusSuccess} />
          <Text
            style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, flex: 1 }}
            numberOfLines={1}
          >
            Sent to agent: {lastSent}
          </Text>
        </View>
      ) : null}
      {errorMsg ? (
        <Text style={{ color: theme.colors.statusWarning, fontSize: fs.xs }}>{errorMsg}</Text>
      ) : null}
    </CardShell>
  );
}

interface FileHtmlState {
  status: "loading" | "ready" | "deleted" | "error";
  html?: string;
  resolvedPath?: string;
  mtimeMs?: number;
  error?: string;
}

function FileHtmlWatchBridge({
  path,
  agentId,
  onEvent,
}: {
  path: string;
  agentId: string;
  onEvent: (next: FileHtmlState) => void;
}) {
  const input = useMemo(() => ({ path, agentId }), [path, agentId]);
  const sub = useSubscription(watchHtmlSubscription, input, (ev) => {
    if (ev.type === "snapshot" || ev.type === "changed") {
      onEvent({
        status: "ready",
        html: ev.html ?? "",
        resolvedPath: ev.resolvedPath,
        mtimeMs: ev.mtimeMs,
      });
    } else if (ev.type === "deleted") {
      onEvent({
        status: "deleted",
        resolvedPath: ev.resolvedPath,
        error: ev.error ?? "File was removed from disk",
      });
    } else {
      onEvent({
        status: "error",
        resolvedPath: ev.resolvedPath,
        error: ev.error ?? "Could not watch HTML file",
      });
    }
  });

  useEffect(() => {
    if (sub.status === "error") {
      onEvent({
        status: "error",
        error: sub.error.message,
      });
    }
  }, [sub, onEvent]);

  return null;
}

export function FileHtmlBlock({ block, ctx }: { block: HtmlBlock; ctx: ViewRenderContext }) {
  const { theme, actions, agentId } = ctx;
  const fs = fontSizes(theme);
  const readHtml = useRpc(readHtmlRpc);
  const frameRef = useRef<HtmlFrameHandle>(null);

  const watchEnabled = block.watch !== false;
  const [state, setState] = useState<FileHtmlState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [frameError, setFrameError] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<string | null>(null);

  const loadOnce = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await readHtml({ path: block.path, agentId });
      if (res.ok && typeof res.html === "string") {
        setState({
          status: "ready",
          html: res.html,
          resolvedPath: res.resolvedPath,
          mtimeMs: res.mtimeMs,
        });
      } else {
        setState({
          status: "error",
          resolvedPath: res.resolvedPath,
          error: res.error ?? "Could not load HTML file",
        });
      }
    } catch (err) {
      setState({
        status: "error",
        error: err instanceof Error ? err.message : "Could not load HTML file",
      });
    } finally {
      setRefreshing(false);
    }
  }, [agentId, block.path, readHtml]);

  useEffect(() => {
    if (!watchEnabled) {
      void loadOnce();
    }
  }, [loadOnce, watchEnabled]);

  const resolvedPath = state.resolvedPath ?? block.path;
  const fileName = basenameOf(resolvedPath) ?? block.path;
  const updatedTime = formatTime(state.mtimeMs);

  const meta = useMemo<HtmlBridgeMeta>(
    () => ({
      hosted: true,
      version: 1,
      mode: "file",
      agentId,
      path: resolvedPath,
      title: block.title ?? fileName,
      mtimeMs: state.mtimeMs,
    }),
    [agentId, block.title, fileName, resolvedPath, state.mtimeMs],
  );

  const bridgedHtml = useMemo(
    () => (state.status === "ready" && state.html ? injectPaseoBridge(state.html, meta) : ""),
    [meta, state.html, state.status],
  );

  const postInit = useCallback(() => {
    frameRef.current?.postMessage({ type: "paseo:init", ...meta });
  }, [meta]);

  const handleMessage = useCallback(
    (message: unknown) => {
      const parsed = parseInboundHtmlMessage(message);
      if (!parsed) return;
      if (parsed.kind === "ready") {
        postInit();
        return;
      }
      if (parsed.kind === "send") {
        setLastSent(parsed.text);
        void actions.send(parsed.text);
        return;
      }
      if (parsed.kind === "draft") {
        void actions.draft(parsed.text);
        return;
      }
      if (parsed.kind === "action") {
        const prompt = formatActionPrompt(parsed, {
          title: block.title ?? fileName,
          path: resolvedPath,
        });
        setLastSent(parsed.label ? `${parsed.id}: ${parsed.label}` : parsed.id);
        void actions.send(prompt);
      }
    },
    [actions, block.title, fileName, postInit, resolvedPath],
  );

  return (
    <View style={{ gap: 8 }}>
      {watchEnabled ? (
        <FileHtmlWatchBridge path={block.path} agentId={agentId} onEvent={setState} />
      ) : null}

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingHorizontal: 10,
          paddingVertical: 7,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface0,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 140 }}>
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              backgroundColor:
                state.status === "ready"
                  ? watchEnabled
                    ? theme.colors.statusSuccess
                    : theme.colors.accent
                  : state.status === "loading"
                    ? theme.colors.foregroundMuted
                    : theme.colors.statusWarning,
            }}
          />
          <Text
            style={{
              color: theme.colors.foreground,
              fontSize: fs.xs,
              fontFamily: "monospace",
              flexShrink: 1,
            }}
            numberOfLines={1}
          >
            {fileName}
          </Text>
          {updatedTime ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
              {watchEnabled ? `Live · ${updatedTime}` : updatedTime}
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            disabled={refreshing}
            onPress={() => void loadOnce()}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 7,
              paddingVertical: 4,
              borderRadius: 6,
              backgroundColor: theme.colors.surface2,
              opacity: refreshing ? 0.5 : pressed ? 0.75 : 1,
            })}
          >
            <Icon name="RefreshCw" size={12} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>Reload</Text>
          </Pressable>

          {actions.openHtmlPanel ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => actions.openHtmlPanel?.(resolvedPath, block.title ?? fileName)}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: theme.colors.accent,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Icon name="PanelRight" size={12} color={theme.colors.accentForeground} />
              <Text
                style={{
                  color: theme.colors.accentForeground,
                  fontSize: fs.xs,
                  fontWeight: "600",
                }}
              >
                Side panel
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            onPress={() => setShowSource((prev) => !prev)}
            style={({ pressed }) => ({
              paddingHorizontal: 7,
              paddingVertical: 4,
              borderRadius: 6,
              backgroundColor: theme.colors.surface2,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>
              {showSource ? "View" : "HTML"}
            </Text>
          </Pressable>
        </View>
      </View>

      {state.status === "loading" ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 14,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
          }}
        >
          <Icon name="Globe" size={14} color={theme.colors.foregroundMuted} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
            Loading {fileName}…
          </Text>
        </View>
      ) : state.status !== "ready" ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 12,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: theme.colors.statusWarning,
            backgroundColor: theme.colors.surface0,
          }}
        >
          <Icon name="AlertTriangle" size={14} color={theme.colors.statusWarning} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm, flex: 1 }}>
            {state.error ?? "Unable to load HTML file"}
          </Text>
        </View>
      ) : showSource ? (
        <ScrollView
          style={{
            maxHeight: 360,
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
            {state.html}
          </Text>
        </ScrollView>
      ) : (
        <View
          style={{
            borderRadius: 8,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
          }}
        >
          <HtmlFrame
            ref={frameRef}
            html={bridgedHtml}
            height={block.height}
            autoHeight={block.height ? false : { min: 140, max: 960 }}
            onLoad={postInit}
            onMessage={handleMessage}
            onError={(ev) => setFrameError(`${ev.type}: ${ev.message}`)}
          />
        </View>
      )}

      {lastSent ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="Check" size={12} color={theme.colors.statusSuccess} />
          <Text
            style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, flex: 1 }}
            numberOfLines={1}
          >
            Sent to agent: {lastSent}
          </Text>
        </View>
      ) : null}

      {frameError ? (
        <Text style={{ color: theme.colors.statusWarning, fontSize: fs.xs }}>{frameError}</Text>
      ) : null}
    </View>
  );
}
