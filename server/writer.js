// Answers one request for AI writing help. It never stores or logs what people wrote.
import { takeTurn } from "./limits.js";
import { ADVERT_LIMIT, NAME_LIMIT, textLimits } from "./rules.js";
/** @import { Counter } from "./limits.js" */
/** @import { WriteAnswer, WriteProblem, WriteRequest } from "./rules.js" */

/** The model would not answer. */
export class Declined extends Error {}

/** @param {WriteAnswer | WriteProblem} body @param {number} [status] @param {Record<string, string>} [headers] */
const answer = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
export const unavailable = () => answer({ error: "unavailable" }, 503);

/** What was asked, if it is something this answers. @param {unknown} value @returns {WriteRequest | undefined} */
export function readRequest(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { kind, person, language, text, role, company, advert } = /** @type {Record<string, unknown>} */ (value);
  if (kind !== "improve" && kind !== "shorten" && kind !== "letter") return;
  if (language !== "en" && language !== "ar") return;
  if (typeof person !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(person)) return;
  if (typeof text !== "string" || !text.trim() || text.length > textLimits[kind]) return;
  /** Something extra: missing or empty is fine, too long is not. @param {unknown} item @param {number} limit */
  const extra = (item, limit) => item === undefined || (typeof item === "string" && item.length <= limit);
  if (!extra(role, NAME_LIMIT) || !extra(company, NAME_LIMIT) || !extra(advert, ADVERT_LIMIT)) return;
  /** @param {unknown} item */
  const said = (item) => typeof item === "string" && item.trim() ? item.trim() : undefined;
  return { kind, person, language, text: text.trim(), role: said(role), ...(kind === "letter" ? { company: said(company), advert: said(advert) } : {}) };
}

/** Browsers say which site a request comes from. Other sites may not spend FrameLab's requests. @param {Request} request */
function fromThisSite({ headers }) {
  try { return new URL(headers.get("origin") ?? "").host === headers.get("host"); } catch { return false; }
}

// Room for the longest request, since Arabic letters take two bytes each.
const BYTES = 4 * (textLimits.letter + ADVERT_LIMIT);

/**
 * @param {object} parts
 * @param {(request: WriteRequest) => Promise<string>} parts.ask The model.
 * @param {Counter} parts.counter
 * @param {string} parts.secret Scrambles internet addresses before they are counted.
 * @param {() => Date} [parts.now]
 * @param {(problem: string) => void} [parts.report] Hears about failures, never about what people wrote.
 */
export function createWriter({ ask, counter, secret, now = () => new Date(), report = console.error }) {
  /** @param {string} step @param {unknown} error */
  const failed = (step, error) => {
    // Messages can repeat what was sent, so only the kind of error is written down.
    const { name, status, type, requestID } = /** @type {Record<string, unknown>} */ (error ?? {});
    report(`AI writing help, ${step}: ${[name, status, type, requestID].filter((item) => typeof item === "string" || typeof item === "number").join(" ")}`);
  };
  /** @param {Request} request */
  return async (request) => {
    if (!fromThisSite(request)) return answer({ error: "origin" }, 403);
    if (Number(request.headers.get("content-length")) > BYTES) return answer({ error: "invalid" }, 413);
    /** @type {WriteRequest | undefined} */
    let asked;
    try { asked = readRequest(await request.json()); } catch { /* Not JSON. */ }
    if (!asked) return answer({ error: "invalid" }, 400);

    let turn;
    // Vercel writes this header itself, so people cannot choose what it says.
    const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    try { turn = await takeTurn(counter, { person: asked.person, address, secret, now: now() }); }
    // Without a count there is no limit on what this costs, so it stops.
    catch (error) { failed("counting", error); return unavailable(); }
    if ("scope" in turn) {
      const { scope, resets } = turn;
      return answer({ error: "limit", scope, resets }, 429, { "Retry-After": String(Math.max(1, Math.ceil((Date.parse(resets) - now().getTime()) / 1000))) });
    }
    try { return answer({ text: await ask(asked), left: turn.left }); }
    catch (error) {
      if (error instanceof Declined) return answer({ error: "declined" }, 422);
      failed("model", error);
      // Our failure should not cost anyone a request.
      await turn.back().catch((problem) => failed("counting", problem));
      return unavailable();
    }
  };
}
