import type { RpcInput } from "@getpaseo/plugin";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { appendDemoRpc, ViewSpec } from "../shared/schema";

const DEMO_SPEC: ViewSpec = {
  type: "card",
  title: "Interactive Views — Live Showcase",
  subtitle: "Every interactive control can either Send directly or drop a draft into your composer.",
  blocks: [
    {
      type: "metrics",
      items: [
        { label: "Parser", value: "Strict JSON", note: "Zod validated", tone: "good" },
        { label: "Prompt", value: "~28 lines", note: "Launch-only hook", tone: "info" },
        { label: "Platforms", value: "All", note: "Desktop · Web · Mobile", tone: "neutral" },
      ],
    },
    {
      type: "tabs",
      tabs: [
        {
          label: "Form",
          blocks: [
            {
              type: "form",
              submitLabel: "Send test answers",
              fields: [
                {
                  id: "visibility",
                  kind: "choice",
                  label: "Repository visibility",
                  options: ["Public", "Private"],
                  default: "Public",
                },
                {
                  id: "extras",
                  kind: "multi",
                  label: "Include extras",
                  options: ["Elyx tokens", "Static SVGs", "Global skill"],
                  default: ["Elyx tokens", "Static SVGs"],
                },
                {
                  id: "cleanup",
                  kind: "toggle",
                  label: "Drop unused v3/v4 script code",
                  default: true,
                },
                {
                  id: "notes",
                  kind: "text",
                  label: "Extra note",
                  placeholder: "Optional tweaks...",
                },
              ],
            },
          ],
        },
        {
          label: "Review Plan",
          blocks: [
            {
              type: "review",
              interactive: true,
              items: [
                {
                  title: "Extract canonical Direction D tokens & SVGs",
                  detail: "Single source of truth for CSS, Tailwind v4, JSON, and Elyx.",
                  meta: "tokens/ + brand/",
                  badge: "core",
                  tone: "good",
                  status: "current",
                },
                {
                  title: "Write BRAND.md + theor-brand agent skill",
                  detail: "Design rules, anti-patterns, project registry, and site vs app guidance.",
                  meta: "BRAND.md",
                  badge: "docs",
                  tone: "info",
                  status: "pending",
                },
                {
                  title: "Wire Elyx exports & push v0.1.0",
                  detail: "Allows downstream repos to import @brand/... over Git.",
                  meta: "elyx.json",
                  badge: "elyx",
                  tone: "warn",
                  status: "pending",
                },
              ],
            },
          ],
        },
        {
          label: "Compare",
          blocks: [
            {
              type: "table",
              columns: ["Component", "Purpose", "Status"],
              rows: [
                ["choices / form", "Fast decisions & multi-question input", { text: "Ready", tone: "good" }],
                ["review", "Per-item approve / skip / comment", { text: "Ready", tone: "good" }],
                ["gallery", "Local image grid + modal zoom + picker", { text: "Ready", tone: "good" }],
                ["iview-html", "Sandboxed HTML/Canvas via HtmlFrame", { text: "Ready", tone: "info" }],
              ],
            },
          ],
        },
      ],
    },
  ],
};

export async function appendDemo(
  { agentId }: RpcInput<typeof appendDemoRpc>,
  context: PluginHandlerContext,
) {
  await context.paseo.agents.ref(agentId).timeline.append({
    type: "plugin",
    id: `iview-demo-${Date.now()}`,
    kind: "interactive-message",
    version: 1,
    data: {
      phase: "complete",
      segments: [
        {
          kind: "iview",
          raw: JSON.stringify(DEMO_SPEC, null, 2),
          streaming: false,
        },
      ],
    },
  });
  return { ok: true };
}
