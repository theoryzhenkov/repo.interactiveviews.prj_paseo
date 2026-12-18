import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import type { Tone } from "../shared/schema";

export interface ViewActions {
  send: (text: string) => Promise<void>;
  draft: (text: string) => Promise<void>;
  openHtmlPanel?: (path: string, title?: string) => void;
  sending: boolean;
}

export interface ViewRenderContext {
  agentId: string;
  theme: PluginTheme;
  compact: boolean;
  actions: ViewActions;
}

export function fontSizes(theme: PluginTheme) {
  return {
    xs: Math.max(11, (theme.fontSize?.sm ?? 12) - 1),
    sm: theme.fontSize?.sm ?? 12,
    base: theme.fontSize?.base ?? 14,
    lg: theme.fontSize?.lg ?? 16,
    code: theme.fontSize?.code ?? 12,
  };
}

export function toneColor(theme: PluginTheme, tone?: Tone): string {
  switch (tone) {
    case "good":
      return theme.colors.statusSuccess;
    case "warn":
      return theme.colors.statusWarning;
    case "bad":
      return theme.colors.statusDanger;
    case "info":
      return theme.colors.accent;
    default:
      return theme.colors.foregroundMuted;
  }
}

export function Badge({
  text,
  tone = "neutral",
  theme,
}: {
  text: string;
  tone?: Tone;
  theme: PluginTheme;
}) {
  const fs = fontSizes(theme);
  const color = toneColor(theme, tone);
  return (
    <View
      style={{
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: color,
        backgroundColor: theme.colors.surface2,
        alignSelf: "flex-start",
      }}
    >
      <Text style={{ color, fontSize: fs.xs, fontWeight: "600" }}>{text}</Text>
    </View>
  );
}

export function ActionBar({
  primaryLabel,
  onPrimary,
  onDraft,
  secondaryLabel,
  onSecondary,
  disabled,
  sentText,
  theme,
  compact,
}: {
  primaryLabel: string;
  onPrimary: () => void;
  onDraft?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  disabled?: boolean;
  sentText?: string | null;
  theme: PluginTheme;
  compact: boolean;
}) {
  const fs = fontSizes(theme);
  return (
    <View style={{ gap: 8, marginTop: 10 }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onPrimary}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: compact ? 12 : 14,
            paddingVertical: 8,
            borderRadius: 8,
            backgroundColor: theme.colors.accent,
            opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
          })}
        >
          <Icon name="Send" size={14} color={theme.colors.accentForeground} />
          <Text
            style={{
              color: theme.colors.accentForeground,
              fontSize: fs.sm,
              fontWeight: "600",
            }}
          >
            {primaryLabel}
          </Text>
        </Pressable>

        {secondaryLabel && onSecondary ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onSecondary}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface2,
              opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
            })}
          >
            <Icon name="Check" size={14} color={theme.colors.foreground} />
            <Text style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "500" }}>
              {secondaryLabel}
            </Text>
          </Pressable>
        ) : null}

        {onDraft ? (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onDraft}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              paddingHorizontal: 10,
              paddingVertical: 8,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface1,
              opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
            })}
          >
            <Icon name="CornerDownLeft" size={13} color={theme.colors.foregroundMuted} />
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
              To composer
            </Text>
          </Pressable>
        ) : null}
      </View>

      {sentText ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
            borderWidth: 1,
            borderColor: theme.colors.statusSuccess,
          }}
        >
          <Icon name="Check" size={13} color={theme.colors.statusSuccess} />
          <Text
            style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs, flex: 1 }}
            numberOfLines={2}
          >
            Sent: {sentText.replace(/\s+/g, " ").trim()}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function CardShell({
  title,
  subtitle,
  rightSlot,
  theme,
  compact,
  children,
}: {
  title?: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  theme: PluginTheme;
  compact: boolean;
  children: ReactNode;
}) {
  const fs = fontSizes(theme);
  const pad = compact ? 12 : 14;
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        padding: pad,
        gap: 10,
      }}
    >
      {title || subtitle || rightSlot ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            {title ? (
              <Text
                style={{
                  color: theme.colors.foreground,
                  fontSize: fs.base,
                  fontWeight: "600",
                }}
              >
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.sm }}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {rightSlot}
        </View>
      ) : null}
      {children}
    </View>
  );
}
