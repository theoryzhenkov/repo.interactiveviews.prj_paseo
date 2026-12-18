import type { PluginClientContext } from "@getpaseo/plugin/client";
import { HtmlAgentPanel, HtmlFilePanel } from "./client/html-panel";
import { createInteractiveMessageRenderer } from "./client/renderer";
import { parseMessageSegments } from "./shared/parse";
import { appendDemoRpc, htmlPanelParamsSchema, timelinePayloadSchema } from "./shared/schema";

export default function contribute(client: PluginClientContext) {
  const stopAgentHtmlPanel = client.addAgentPanel({
    id: "html-panel",
    title: "Live HTML",
    icon: "Globe",
    params: htmlPanelParamsSchema,
    identity: ({ agentId, path }) => `${agentId}:${path}`,
    Component: HtmlAgentPanel,
  });

  const stopFileHtmlPanel = client.addFilePanel({
    id: "html-preview",
    title: "Live HTML Preview",
    icon: "Globe",
    files: {
      extensions: ["html", "htm"],
    },
    Component: HtmlFilePanel,
  });

  const InteractiveMessageRenderer = createInteractiveMessageRenderer(
    ({ workspaceId, agentId, path, title }) => {
      const layout = client.workspaceLayout(workspaceId);
      layout.open(
        {
          panelId: "html-panel",
          params: title ? { agentId, path, title } : { agentId, path },
        },
        {
          placement: { type: "beside" },
          intent: "reveal",
        },
      );
    },
  );

  const stopTransformer = client.addTimelineTransformer({
    id: "interactive-views",
    query: { itemType: "assistant_message" },
    transform({ item, phase }) {
      const segments = parseMessageSegments(item.text, phase);
      if (!segments) return undefined;
      return {
        items: [
          {
            type: "plugin",
            kind: "interactive-message",
            version: 1,
            data: { segments, phase },
          },
        ],
      };
    },
  });

  const stopRenderer = client.addTimelineRenderer({
    kind: "interactive-message",
    version: 1,
    schema: timelinePayloadSchema,
    Component: InteractiveMessageRenderer,
  });

  const stopDemoCommand = client.addSlashCommand({
    name: "iview-demo",
    description: "Insert a live Interactive Views showcase into this chat",
    argumentHint: "",
    context: "agent",
    async onSubmit({ agent, rpc }) {
      await rpc(appendDemoRpc, { agentId: agent.id });
    },
  });

  return () => {
    stopDemoCommand();
    stopRenderer();
    stopTransformer();
    stopFileHtmlPanel();
    stopAgentHtmlPanel();
  };
}
