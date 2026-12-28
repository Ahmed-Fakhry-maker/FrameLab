// Stands in for the model and the counter on a developer's computer and in tests. Nothing leaves the computer,
// and the live site never uses this file.
import { memoryCounter } from "./limits.js";
import { WRITE_PATH } from "./rules.js";
import { createWriter, Declined } from "./writer.js";
/** @import { IncomingMessage, ServerResponse } from "node:http" */
/** @import { WriteRequest } from "./rules.js" */

/** Answers at once, and always the same. Text with [decline] or [fail] in it shows what happens then. @param {WriteRequest} request */
export async function fakeModel({ kind, language, text, role, company }) {
  if (text.includes("[decline]")) throw new Declined();
  if (text.includes("[fail]")) throw new Error(`The fake model failed on: ${text}`);
  const arabic = language === "ar";
  if (kind === "improve") return `${arabic ? "صياغة أفضل:" : "Better:"} ${text}`;
  if (kind === "shorten") return text.split(/(?<=[.!?؟])\s+/)[0];
  return (arabic
    ? [`أتقدم بطلبي ${role ? `لوظيفة ${role}` : "للعمل"}${company ? ` لدى ${company}` : ""}.`, "هذه رسالة تجريبية.", "شكرًا لوقتكم."]
    : [`I am applying ${role ? `for the ${role} role` : "to work"}${company ? ` at ${company}` : ""}.`, "This is a test letter.", "Thank you for your time."]).join("\n");
}

/** Answers AI requests on a local server, with today's limits. It says whether the request was one of those. */
export function fakeWriter() {
  const write = createWriter({ ask: fakeModel, counter: memoryCounter(), secret: "local" });
  /** @param {IncomingMessage} request @param {ServerResponse} response */
  return async (request, response) => {
    if (request.url?.split("?")[0] !== WRITE_PATH) return false;
    if (request.method !== "POST") { response.writeHead(405).end(); return true; }
    const parts = [];
    for await (const part of request) parts.push(part);
    const headers = Object.entries(request.headers).map(([name, value]) => /** @type {[string, string]} */ ([name, String(value)]));
    const answer = await write(new Request(`http://localhost${WRITE_PATH}`, { method: "POST", headers, body: Buffer.concat(parts) }));
    response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
    return true;
  };
}
