import { HtmlFrame, Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CardShell, fontSizes, type ViewRenderContext } from "./theme";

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
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);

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

  const handleMessage = (message: unknown) => {
    if (!message || typeof message !== "object") return;
    const msg = message as Record<string, unknown>;
    if (typeof msg.text !== "string" || !msg.text.trim()) return;
    if (msg.type === "send") {
      void actions.send(msg.text);
    } else if (msg.type === "draft") {
      void actions.draft(msg.text);
    }
  };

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
            {html}
          </Text>
        </View>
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
            html={html}
            autoHeight={{ min: 100, max: 900 }}
            onMessage={handleMessage}
            onError={(ev) => setErrorMsg(`${ev.type}: ${ev.message}`)}
          />
        </View>
      )}
      {errorMsg ? (
        <Text style={{ color: theme.colors.statusWarning, fontSize: fs.xs }}>{errorMsg}</Text>
      ) : null}
    </CardShell>
  );
}
