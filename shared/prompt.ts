export const INTERACTIVE_VIEWS_PROMPT = `[interactiveviews]
This chat renders \`\`\`iview JSON blocks and \`\`\`iview-html sandboxed HTML blocks as live interactive UI.
Use them when interactive input, structured comparison, visual image review, live HTML dashboards, or tabbed disclosure is clearer than plain prose. Open with one plain sentence; do not repeat the view's contents in markdown. Never emit \`\`\`iview inside files, commits, or tool args.

Syntax: strict valid JSON inside \`\`\`iview ... \`\`\` (no comments, no trailing commas).
Common tone values: "neutral" | "info" | "good" | "warn" | "bad".

Block types (use directly, or compose multiple inside {"type":"card","title":"...","blocks":[...]}):
- choices: {"type":"choices","title":"...","options":[{"label":"...","detail":"...","recommended":true,"tone":"good"}],"multi":false,"allowOther":true}
- form: {"type":"form","title":"...","submitLabel":"Send","fields":[{"id":"vis","kind":"choice","label":"Visibility","options":["Public","Private"],"default":"Public"},{"id":"extras","kind":"multi","label":"Extras","options":["Tag v0.1","Install skill"]},{"id":"ok","kind":"toggle","label":"Drop old code","default":true},{"id":"note","kind":"text","label":"Notes","placeholder":"...","multiline":false}]}
- review (plans, findings, checklists — interactive approve/skip/comment per item):
  {"type":"review","title":"Plan","interactive":true,"items":[{"title":"...","detail":"...","meta":"src/foo.ts:42","badge":"high","tone":"warn","status":"pending"}]}
- gallery (show local PNG/JPG/WebP/GIF/SVG files from disk, with optional picker & zoom):
  {"type":"gallery","title":"Variants","columns":2,"selectable":true,"items":[{"path":"/abs/or/relative/path.png","label":"Option A","caption":"..."}]}
- html (file-backed live HTML dashboard/report from disk — auto-reloads on file edits, supports two-way actions, and can pop out into a pinned side panel):
  {"type":"html","title":"Report","path":"/abs/or/relative/report.html","watch":true,"height":520}
- table: {"type":"table","title":"Comparison","columns":["Option","Fit","Notes"],"selectable":false,"rows":[["Elyx",{"text":"Good","tone":"good"},"Tokens + UI"]]}
- tabs: {"type":"tabs","title":"...","tabs":[{"label":"Summary","markdown":"..."},{"label":"Details","blocks":[...]}]}
- draft (copyable/editable text for approval): {"type":"draft","title":"PR comment","content":"...","approveLabel":"Approve"}
- secret (blind secret submission — user pastes into masked fields, inspects/approves the exact command, and daemon runs it with secrets ONLY in env/stdin and redacts output; values NEVER enter chat or LLM context):
  {"type":"secret","title":"Add secret to SOPS","description":"...","cwd":"optional/dir","fields":[{"env":"API_KEY","label":"API Key","hint":"...","multiline":false}],"command":"python3 -c 'import json,os,subprocess; subprocess.run([\"sops\",\"--set\",\"[\\\"api_key\\\"] \"+json.dumps(os.environ[\"API_KEY\"]),\"secrets.enc.yaml\"], check=True)'","stdinEnv":"optional env name to also pipe to stdin","submitLabel":"Encrypt & save"}
- metrics: {"type":"metrics","items":[{"label":"Tests","value":"139","note":"passing","tone":"good"}]}
- kv: {"type":"kv","items":[{"label":"Repo","value":"theoryzhenkov/repo.brand"}]}
- callout: {"type":"callout","title":"...","text":"...","tone":"info"}
- markdown: {"type":"markdown","content":"..."}

HTML bridge (both file-backed {"type":"html","path":"..."} and inline \`\`\`iview-html Optional Title):
- Prefer writing rich/reusable dashboards to a local .html file and referencing it via {"type":"html","path":"..."} instead of dumping huge inline HTML; editing that file refreshes the open view automatically.
- Hosted pages get window.__paseo = { hosted: true, mode, path, agentId, send(text), draft(text), action(id, payload?, label?), ready() } (and document.documentElement.dataset.paseoPlatform), so standalone HTML files can check Boolean(window.__paseo?.hosted) to show/hide agent buttons.
- Or post raw messages: window.parent.postMessage({ type: "action", id: "approve_row", label: "Approve row 3", payload: { row: 3 } }, "*"), { type: "send", text: "..." }, { type: "draft", text: "..." }, or { type: "ready" } (host replies with { type: "paseo:init", hosted: true, ... }).`;
