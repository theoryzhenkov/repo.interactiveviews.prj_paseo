import {
  type PluginAgentPanelProps,
  type PluginFilePanelProps,
  useComposers,
  useFileText,
  usePaseo,
  useRpc,
  useSubscription,
} from "@getpaseo/plugin/client";
import { HtmlFrame, type HtmlFrameHandle, Icon, useToast } from "@getpaseo/plugin/client/ui";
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
  type htmlPanelParamsSchema,
  readHtmlRpc,
  watchHtmlSubscription,
} from "../shared/schema";
import { fontSizes } from "./theme";

type HtmlPanelParams = z.infer<typeof htmlPanelParamsSchema>;

function formatTime(ms?: number): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function HtmlAgentPanel({
  params,
  theme,
  tab,
}: PluginAgentPanelProps<HtmlPanelParams>) {
  const fs = fontSizes(theme);
  const paseo = usePaseo();
  const toast = useToast();
  const readHtml = useRpc(readHtmlRpc);
  const composers = useComposers({ agentId: params.agentId });
  const frameRef = useRef<HtmlFrameHandle>(null);

  const [state, setState] = useState<{
    status: "loading" | "ready" | "deleted" | "error";
    html?: string;
    resolvedPath?: string;
    mtimeMs?: number;
    error?: string;
  }>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [frameError, setFrameError] = useState<string | null>(null);

  const fileName = basenameOf(state.resolvedPath ?? params.path) ?? params.path;
  const displayTitle = params.title ?? fileName;

  useEffect(() => {
    tab.setTitle(displayTitle);
  }, [displayTitle, tab]);

  const subInput = useMemo(
    () => ({ path: params.path, agentId: params.agentId }),
    [params.agentId, params.path],
  );

  const sub = useSubscription(watchHtmlSubscription, subInput, (ev) => {
    if (ev.type === "snapshot" || ev.type === "changed") {
      setState({
        status: "ready",
        html: ev.html ?? "",
        resolvedPath: ev.resolvedPath,
        mtimeMs: ev.mtimeMs,
      });
    } else if (ev.type === "deleted") {
      setState({
        status: "deleted",
        resolvedPath: ev.resolvedPath,
        error: ev.error ?? "HTML file was deleted",
      });
    } else {
      setState({
        status: "error",
        resolvedPath: ev.resolvedPath,
        error: ev.error ?? "Failed to watch HTML file",
      });
    }
  });

  useEffect(() => {
    if (sub.status === "error") {
      setState({ status: "error", error: sub.error.message });
    }
  }, [sub]);

  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await readHtml({ path: params.path, agentId: params.agentId });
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
          error: res.error ?? "Failed to read HTML file",
        });
      }
    } catch (err) {
      setState({
        status: "error",
        error: err instanceof Error ? err.message : "Failed to read HTML file",
      });
    } finally {
      setRefreshing(false);
    }
  }, [params.agentId, params.path, readHtml]);

  const sendToAgent = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      try {
        try {
          await paseo.agents.ref(params.agentId).send(clean, { activeTurnBehavior: "queue" });
        } catch {
          await paseo.agents.ref(params.agentId).send(clean);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to send message to agent");
      }
    },
    [params.agentId, paseo, toast],
  );

  const draftToAgent = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const composer = composers[0];
      if (!composer) {
        toast.error("Agent composer is not available right now");
        return;
      }
      const prefix = composer.prompt.trim().length > 0 ? "\n\n" : "";
      composer.insertText(`${prefix}${clean}`);
      try {
        await composer.focus();
      } catch {
        // Ignore focus failure when panel stays focused.
      }
      toast.show("Added to composer", { variant: "info" });
    },
    [composers, toast],
  );

  const resolvedPath = state.resolvedPath ?? params.path;
  const meta = useMemo<HtmlBridgeMeta>(
    () => ({
      hosted: true,
      version: 1,
      mode: "panel",
      agentId: params.agentId,
      path: resolvedPath,
      title: displayTitle,
      mtimeMs: state.mtimeMs,
    }),
    [displayTitle, params.agentId, resolvedPath, state.mtimeMs],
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
        setLastAction(parsed.text);
        void sendToAgent(parsed.text);
        return;
      }
      if (parsed.kind === "draft") {
        void draftToAgent(parsed.text);
        return;
      }
      if (parsed.kind === "action") {
        const prompt = formatActionPrompt(parsed, {
          title: displayTitle,
          path: resolvedPath,
        });
        setLastAction(parsed.label ? `${parsed.id}: ${parsed.label}` : parsed.id);
        void sendToAgent(prompt);
      }
    },
    [displayTitle, draftToAgent, postInit, resolvedPath, sendToAgent],
  );

  const updatedTime = formatTime(state.mtimeMs);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 999,
              backgroundColor:
                state.status === "ready"
                  ? theme.colors.statusSuccess
                  : state.status === "loading"
                    ? theme.colors.foregroundMuted
                    : theme.colors.statusWarning,
            }}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "600" }}
              numberOfLines={1}
            >
              {displayTitle}
            </Text>
            <Text
              style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, fontFamily: "monospace" }}
              numberOfLines={1}
            >
              {resolvedPath}
              {updatedTime ? ` · Live ${updatedTime}` : ""}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            disabled={refreshing}
            onPress={() => void reload()}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 8,
              paddingVertical: 5,
              borderRadius: 6,
              backgroundColor: theme.colors.surface2,
              opacity: refreshing ? 0.5 : pressed ? 0.75 : 1,
            })}
          >
            <Icon name="RefreshCw" size={12} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>Reload</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setShowSource((prev) => !prev)}
            style={({ pressed }) => ({
              paddingHorizontal: 8,
              paddingVertical: 5,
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

      {lastAction ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 14,
            paddingVertical: 6,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
          }}
        >
          <Icon name="Check" size={12} color={theme.colors.statusSuccess} />
          <Text
            style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, flex: 1 }}
            numberOfLines={1}
          >
            Sent to agent: {lastAction}
          </Text>
        </View>
      ) : null}

      {frameError ? (
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 6,
            backgroundColor: theme.colors.surface1,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.statusWarning,
          }}
        >
          <Text style={{ color: theme.colors.statusWarning, fontSize: fs.xs }}>{frameError}</Text>
        </View>
      ) : null}

      {state.status === "loading" ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
            Loading {fileName}…
          </Text>
        </View>
      ) : state.status !== "ready" ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 }}>
          <Icon name="AlertTriangle" size={20} color={theme.colors.statusWarning} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm, textAlign: "center" }}>
            {state.error ?? "Could not load HTML file"}
          </Text>
        </View>
      ) : showSource ? (
        <ScrollView style={{ flex: 1, padding: 14 }}>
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
        <View style={{ flex: 1 }}>
          <HtmlFrame
            ref={frameRef}
            html={bridgedHtml}
            fill
            onLoad={postInit}
            onMessage={handleMessage}
            onError={(ev) => setFrameError(`${ev.type}: ${ev.message}`)}
          />
        </View>
      )}
    </View>
  );
}

export function HtmlFilePanel({ file, theme, tab }: PluginFilePanelProps) {
  const fs = fontSizes(theme);
  const toast = useToast();
  const fileState = useFileText(file);
  const frameRef = useRef<HtmlFrameHandle>(null);
  const [showSource, setShowSource] = useState(false);
  const [frameError, setFrameError] = useState<string | null>(null);

  useEffect(() => {
    tab.setTitle(file.name);
  }, [file.name, tab]);

  const meta = useMemo<HtmlBridgeMeta>(
    () => ({
      hosted: true,
      version: 1,
      mode: "file-panel",
      path: file.path,
      title: file.name,
    }),
    [file.name, file.path],
  );

  const bridgedHtml = useMemo(
    () => (fileState.status === "ready" ? injectPaseoBridge(fileState.text, meta) : ""),
    [fileState, meta],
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
      toast.show("Open this HTML via an agent's iview html block to route actions back to that agent", {
        variant: "info",
      });
    },
    [postInit, toast],
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "600" }}
            numberOfLines={1}
          >
            {file.name}
          </Text>
          <Text
            style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, fontFamily: "monospace" }}
            numberOfLines={1}
          >
            {file.path} · Live file preview
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowSource((prev) => !prev)}
          style={({ pressed }) => ({
            paddingHorizontal: 8,
            paddingVertical: 5,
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

      {frameError ? (
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 6,
            backgroundColor: theme.colors.surface1,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.statusWarning,
          }}
        >
          <Text style={{ color: theme.colors.statusWarning, fontSize: fs.xs }}>{frameError}</Text>
        </View>
      ) : null}

      {fileState.status === "loading" ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
            Loading {file.name}…
          </Text>
        </View>
      ) : fileState.status === "error" ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 }}>
          <Icon name="AlertTriangle" size={20} color={theme.colors.statusWarning} />
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm, textAlign: "center" }}>
            {fileState.error.message}
          </Text>
        </View>
      ) : showSource ? (
        <ScrollView style={{ flex: 1, padding: 14 }}>
          <Text
            selectable
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: fs.code,
              fontFamily: "monospace",
            }}
          >
            {fileState.text}
          </Text>
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <HtmlFrame
            ref={frameRef}
            html={bridgedHtml}
            fill
            onLoad={postInit}
            onMessage={handleMessage}
            onError={(ev) => setFrameError(`${ev.type}: ${ev.message}`)}
          />
        </View>
      )}
    </View>
  );
}
