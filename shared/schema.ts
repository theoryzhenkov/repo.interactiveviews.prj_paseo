import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const toneSchema = z.enum(["neutral", "info", "good", "warn", "bad"]);
export type Tone = z.infer<typeof toneSchema>;

export const choiceOptionSchema = z.object({
  label: z.string(),
  value: z.string().optional(),
  detail: z.string().optional(),
  recommended: z.boolean().optional(),
  tone: toneSchema.optional(),
});

export const choicesBlockSchema = z.object({
  type: z.literal("choices"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  prompt: z.string().optional(),
  options: z.array(choiceOptionSchema).min(1),
  multi: z.boolean().optional(),
  allowOther: z.boolean().optional(),
  submitLabel: z.string().optional(),
});

export const formFieldSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string(),
    kind: z.literal("choice"),
    label: z.string(),
    hint: z.string().optional(),
    options: z.array(z.string()).min(1),
    default: z.string().optional(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal("multi"),
    label: z.string(),
    hint: z.string().optional(),
    options: z.array(z.string()).min(1),
    default: z.array(z.string()).optional(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal("toggle"),
    label: z.string(),
    hint: z.string().optional(),
    default: z.boolean().optional(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal("text"),
    label: z.string(),
    hint: z.string().optional(),
    placeholder: z.string().optional(),
    default: z.string().optional(),
    multiline: z.boolean().optional(),
  }),
]);

export const formBlockSchema = z.object({
  type: z.literal("form"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  fields: z.array(formFieldSchema).min(1),
  submitLabel: z.string().optional(),
});

export const reviewItemSchema = z.object({
  id: z.string().optional(),
  title: z.string(),
  detail: z.string().optional(),
  meta: z.string().optional(),
  badge: z.string().optional(),
  tone: toneSchema.optional(),
  status: z.enum(["done", "current", "pending", "blocked"]).optional(),
});

export const reviewBlockSchema = z.object({
  type: z.literal("review"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  items: z.array(reviewItemSchema).min(1),
  interactive: z.boolean().optional(),
  approveLabel: z.string().optional(),
  submitLabel: z.string().optional(),
});

export const galleryItemSchema = z.object({
  path: z.string(),
  label: z.string().optional(),
  caption: z.string().optional(),
});

export const galleryBlockSchema = z.object({
  type: z.literal("gallery"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  items: z.array(galleryItemSchema).min(1),
  columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  selectable: z.boolean().optional(),
  multi: z.boolean().optional(),
  submitLabel: z.string().optional(),
});

export const tableCellSchema = z.union([
  z.string(),
  z.number(),
  z.object({
    text: z.string(),
    tone: toneSchema.optional(),
  }),
]);

export const tableBlockSchema = z.object({
  type: z.literal("table"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  columns: z.array(z.string()).min(1),
  rows: z.array(z.array(tableCellSchema)),
  selectable: z.boolean().optional(),
  submitLabel: z.string().optional(),
});

export const metricItemSchema = z.object({
  label: z.string(),
  value: z.union([z.string(), z.number()]),
  note: z.string().optional(),
  tone: toneSchema.optional(),
});

export const metricsBlockSchema = z.object({
  type: z.literal("metrics"),
  title: z.string().optional(),
  items: z.array(metricItemSchema).min(1),
});

export const kvBlockSchema = z.object({
  type: z.literal("kv"),
  title: z.string().optional(),
  items: z
    .array(
      z.object({
        label: z.string(),
        value: z.union([z.string(), z.number()]),
        tone: toneSchema.optional(),
      }),
    )
    .min(1),
});

export const calloutBlockSchema = z.object({
  type: z.literal("callout"),
  title: z.string().optional(),
  text: z.string(),
  tone: toneSchema.optional(),
});

export const draftBlockSchema = z.object({
  type: z.literal("draft"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  content: z.string(),
  approveLabel: z.string().optional(),
  approveReply: z.string().optional(),
});

export const markdownBlockSchema = z.object({
  type: z.literal("markdown"),
  content: z.string(),
});

export const secretFieldSchema = z.object({
  env: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "env must be a valid environment variable name"),
  label: z.string(),
  hint: z.string().optional(),
  placeholder: z.string().optional(),
  multiline: z.boolean().optional(),
  required: z.boolean().optional(),
});

export const secretBlockSchema = z.object({
  type: z.literal("secret"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  description: z.string().optional(),
  fields: z.array(secretFieldSchema).min(1),
  command: z.string().min(1),
  cwd: z.string().optional(),
  stdinEnv: z.string().optional(),
  submitLabel: z.string().optional(),
});

export const htmlBlockSchema = z.object({
  type: z.literal("html"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  path: z.string().min(1),
  watch: z.boolean().optional(),
  height: z.number().int().min(120).max(2000).optional(),
});

export const leafBlockSchema = z.discriminatedUnion("type", [
  choicesBlockSchema,
  formBlockSchema,
  reviewBlockSchema,
  galleryBlockSchema,
  tableBlockSchema,
  metricsBlockSchema,
  kvBlockSchema,
  calloutBlockSchema,
  draftBlockSchema,
  markdownBlockSchema,
  secretBlockSchema,
  htmlBlockSchema,
]);

export type LeafBlock = z.infer<typeof leafBlockSchema>;

export const tabsBlockSchema = z.object({
  type: z.literal("tabs"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  tabs: z
    .array(
      z.object({
        label: z.string(),
        markdown: z.string().optional(),
        blocks: z.array(leafBlockSchema).optional(),
      }),
    )
    .min(1),
});

export const cardBlockSchema = z.object({
  type: z.literal("card"),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  blocks: z.array(z.union([leafBlockSchema, tabsBlockSchema])).min(1),
});

export const viewSpecSchema = z.union([leafBlockSchema, tabsBlockSchema, cardBlockSchema]);
export type ViewSpec = z.infer<typeof viewSpecSchema>;

export const messageSegmentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("markdown"),
    text: z.string(),
  }),
  z.object({
    kind: z.literal("iview"),
    raw: z.string(),
    streaming: z.boolean(),
  }),
  z.object({
    kind: z.literal("html"),
    title: z.string().optional(),
    html: z.string(),
    streaming: z.boolean(),
  }),
]);

export type MessageSegment = z.infer<typeof messageSegmentSchema>;

export const timelinePayloadSchema = z.object({
  segments: z.array(messageSegmentSchema),
  phase: z.enum(["streaming", "complete"]),
});

export type TimelinePayload = z.infer<typeof timelinePayloadSchema>;

export const readImageRpc = defineRpc({
  name: "iview.read_image",
  input: z.object({
    path: z.string(),
    agentId: z.string().optional(),
  }),
  output: z.object({
    ok: z.boolean(),
    dataUrl: z.string().optional(),
    mimeType: z.string().optional(),
    resolvedPath: z.string().optional(),
    error: z.string().optional(),
  }),
});

export const appendDemoRpc = defineRpc({
  name: "iview.append_demo",
  input: z.object({
    agentId: z.string(),
  }),
  output: z.object({
    ok: z.boolean(),
  }),
});

export const runSecretCommandRpc = defineRpc({
  name: "iview.run_secret_command",
  input: z.object({
    agentId: z.string().optional(),
    command: z.string().min(1),
    cwd: z.string().optional(),
    secrets: z.record(z.string(), z.string()),
    stdinEnv: z.string().optional(),
  }),
  output: z.object({
    ok: z.boolean(),
    exitCode: z.number().nullable(),
    stdout: z.string(),
    stderr: z.string(),
    resolvedCwd: z.string().optional(),
    durationMs: z.number(),
    error: z.string().optional(),
  }),
});

export const htmlPanelParamsSchema = z.object({
  path: z.string().min(1),
  title: z.string().optional(),
});

export const readHtmlRpc = defineRpc({
  name: "iview.read_html",
  input: z.object({
    path: z.string().min(1),
    agentId: z.string().optional(),
  }),
  output: z.object({
    ok: z.boolean(),
    html: z.string().optional(),
    resolvedPath: z.string().optional(),
    mtimeMs: z.number().optional(),
    size: z.number().optional(),
    error: z.string().optional(),
  }),
});

export const watchHtmlSubscription = defineSubscription({
  name: "iview.watch_html",
  input: z.object({
    path: z.string().min(1),
    agentId: z.string().optional(),
  }),
  event: z.object({
    type: z.enum(["snapshot", "changed", "deleted", "error"]),
    html: z.string().optional(),
    resolvedPath: z.string().optional(),
    mtimeMs: z.number().optional(),
    size: z.number().optional(),
    error: z.string().optional(),
  }),
});
