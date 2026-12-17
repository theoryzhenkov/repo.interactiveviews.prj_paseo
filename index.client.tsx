import type { PluginClientContext } from "@getpaseo/plugin/client";
import { InteractiveMessageRenderer } from "./client/renderer";
import { parseMessageSegments } from "./shared/parse";
import { appendDemoRpc, timelinePayloadSchema } from "./shared/schema";

export default function contribute(client: PluginClientContext) {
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
  };
}
