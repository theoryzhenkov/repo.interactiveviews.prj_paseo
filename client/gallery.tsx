import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { z } from "zod";
import { type galleryBlockSchema, readImageRpc } from "../shared/schema";
import { ActionBar, fontSizes, type ViewRenderContext } from "./theme";

type GalleryBlock = z.output<typeof galleryBlockSchema>;

function ImageTile({
  path,
  label,
  caption,
  selected,
  selectable,
  onSelect,
  onZoom,
  ctx,
}: {
  path: string;
  label?: string;
  caption?: string;
  selected: boolean;
  selectable: boolean;
  onSelect: () => void;
  onZoom: (dataUrl: string) => void;
  ctx: ViewRenderContext;
}) {
  const { theme, agentId } = ctx;
  const fs = fontSizes(theme);
  const loadImage = useRpc(readImageRpc);

  const query = useQuery({
    queryKey: ["interactiveviews", "image", agentId, path],
    queryFn: () => loadImage({ path, agentId }),
    staleTime: 60_000,
    retry: false,
  });

  const dataUrl = query.data?.ok ? query.data.dataUrl : undefined;

  return (
    <View
      style={{
        borderRadius: 8,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: theme.colors.surface0,
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (selectable) {
            onSelect();
          } else if (dataUrl) {
            onZoom(dataUrl);
          }
        }}
        style={{
          height: 180,
          backgroundColor: theme.colors.surface2,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {query.isLoading ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }}>Loading…</Text>
        ) : dataUrl ? (
          <Image
            source={{ uri: dataUrl }}
            resizeMode="contain"
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <View style={{ padding: 12, alignItems: "center", gap: 4 }}>
            <Icon name="ImageOff" size={18} color={theme.colors.foregroundMuted} />
            <Text
              style={{ color: theme.colors.statusWarning, fontSize: fs.xs, textAlign: "center" }}
              numberOfLines={3}
            >
              {query.data?.error ?? "Unable to load image"}
            </Text>
          </View>
        )}
      </Pressable>

      <View
        style={{
          padding: 8,
          gap: 4,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={{ color: theme.colors.foreground, fontSize: fs.sm, fontWeight: "600" }}
            numberOfLines={1}
          >
            {label ?? path.split("/").pop() ?? path}
          </Text>
          {caption ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs.xs }} numberOfLines={2}>
              {caption}
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {dataUrl ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zoom image"
              onPress={() => onZoom(dataUrl)}
              style={{
                padding: 5,
                borderRadius: 6,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Icon name="Maximize2" size={13} color={theme.colors.foregroundMuted} />
            </Pressable>
          ) : null}
          {selectable ? (
            <Pressable
              accessibilityRole="button"
              onPress={onSelect}
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 1.5,
                borderColor: selected ? theme.colors.accent : theme.colors.border,
                backgroundColor: selected ? theme.colors.accent : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {selected ? <Icon name="Check" size={12} color={theme.colors.accentForeground} /> : null}
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function GalleryView({ block, ctx }: { block: GalleryBlock; ctx: ViewRenderContext }) {
  const { theme, compact, actions } = ctx;
  const fs = fontSizes(theme);
  const cols = compact ? 1 : (block.columns ?? (block.items.length === 1 ? 1 : 2));
  const [selectedIdx, setSelectedIdx] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [sentText, setSentText] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<{ title: string; uri: string } | null>(null);

  const toggleIndex = (idx: number) => {
    setSelectedIdx((prev) => {
      if (block.multi) {
        return prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      }
      return prev.includes(idx) ? [] : [idx];
    });
  };

  const buildReply = () => {
    const picked = selectedIdx
      .map((i) => block.items[i])
      .filter(Boolean)
      .map((item) => item?.label ?? item?.path);
    const lines: string[] = [];
    if (picked.length > 0) {
      lines.push(`Selected: ${picked.join(", ")}`);
    }
    if (note.trim()) {
      lines.push(`Notes: ${note.trim()}`);
    }
    return lines.join("\n");
  };

  const canSubmit = selectedIdx.length > 0 || note.trim().length > 0;

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        {block.items.map((item, idx) => (
          <View
            key={`${item.path}-${idx}`}
            style={{
              width: cols === 1 ? "100%" : cols === 2 ? "48%" : "31%",
              flexGrow: 1,
              minWidth: compact ? 220 : 200,
            }}
          >
            <ImageTile
              path={item.path}
              label={item.label}
              caption={item.caption}
              selected={selectedIdx.includes(idx)}
              selectable={Boolean(block.selectable)}
              onSelect={() => toggleIndex(idx)}
              onZoom={(uri) =>
                setZoomed({ title: item.label ?? item.path.split("/").pop() ?? "Image", uri })
              }
              ctx={ctx}
            />
          </View>
        ))}
      </View>

      {block.selectable ? (
        <View style={{ gap: 8 }}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Optional notes on your pick…"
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
            primaryLabel={block.submitLabel ?? "Send selection"}
            disabled={!canSubmit || actions.sending}
            sentText={sentText}
            theme={theme}
            compact={compact}
            onPrimary={async () => {
              const reply = buildReply();
              if (!reply) return;
              await actions.send(reply);
              setSentText(reply);
            }}
            onDraft={async () => {
              const reply = buildReply();
              if (!reply) return;
              await actions.draft(reply);
            }}
          />
        </View>
      ) : null}

      <Modal
        title={zoomed?.title ?? "Preview"}
        open={Boolean(zoomed)}
        onOpenChange={(open) => {
          if (!open) setZoomed(null);
        }}
      >
        <Modal.Content>
          {zoomed ? (
            <Image
              source={{ uri: zoomed.uri }}
              resizeMode="contain"
              style={{ width: "100%", height: 520 }}
            />
          ) : null}
        </Modal.Content>
      </Modal>
    </View>
  );
}
