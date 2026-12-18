import type { PluginServerContext } from "@getpaseo/plugin/server";
import { appendDemo } from "./server/demo";
import { readHtml, watchHtml } from "./server/html";
import { readImage } from "./server/images";
import { runSecretCommand } from "./server/secret";
import { INTERACTIVE_VIEWS_PROMPT } from "./shared/prompt";
import {
  appendDemoRpc,
  readHtmlRpc,
  readImageRpc,
  runSecretCommandRpc,
  watchHtmlSubscription,
} from "./shared/schema";

export default function contribute(server: PluginServerContext) {
  server.handle(readImageRpc, readImage);
  server.handle(readHtmlRpc, readHtml);
  server.handle(watchHtmlSubscription, watchHtml);
  server.handle(appendDemoRpc, appendDemo);
  server.handle(runSecretCommandRpc, runSecretCommand);

  const removeHook = server.addHook("agent.open.before", async ({ request }) => {
    if (request.background || request.purpose !== "interactive") return;
    if (!request.capabilities.appendSystemPrompt) return;

    const existing = request.appendSystemPrompt ?? [];
    if (existing.some((entry) => entry.includes("[interactiveviews]"))) {
      return;
    }

    return {
      ...request,
      appendSystemPrompt: [...existing, INTERACTIVE_VIEWS_PROMPT],
    };
  });

  return () => {
    removeHook();
  };
}
