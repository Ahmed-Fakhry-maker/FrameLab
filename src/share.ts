// A CV inside a link. The CV goes after the #, which browsers never send to a server, so sharing needs no
// server and FrameLab never sees the CV. No browser-only code, so tests can run it.
import { parseCv, writeCv } from "./cv.ts";
import type { Cv } from "./cv.ts";
import { later } from "./i18n.ts";

export const SHARE_PATH = "/view/";
/** Some apps and email programs cut longer links short. */
export const SHARE_LIMIT = 8000;
/** The most a link may unpack to, so a made-up link cannot fill the memory. */
const UNPACKED_LIMIT = 400_000;
const VERSION = "1";
export type Paper = "a4" | "letter";
export type Shared = { cv: Cv; paper: Paper };

/** Why a link could not be opened, in words to show. */
export class ShareError extends Error {}
const broken = () => new ShareError(later("This link is broken or incomplete. Ask the person who sent it for it again."));

/** What a link carries: the CV without its photo, its letters, or the sample it started from. */
export function sharedPart(cv: Cv): Cv {
  const { letters: _letters, sample: _sample, ...rest } = cv, { photo: _photo, ...person } = cv.person;
  return { ...rest, person };
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, most = Infinity) {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader(), parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { await reader.cancel().catch(() => {}); throw broken(); }
    parts.push(value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) { whole.set(part, at); at += part.length; }
  return whole;
}
const toBase64Url = (bytes: Uint8Array) => {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};
const fromBase64Url = (code: string) => {
  if (!/^[A-Za-z0-9_-]+$/.test(code) || code.length % 4 === 1) throw broken();
  const text = atob(code.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((code.length + 3) % 4));
  return Uint8Array.from(text, (letter) => letter.charCodeAt(0));
};

/** The part of a link after the #: a version, a dot, then the CV packed small. */
export async function packCv(cv: Cv, paper: Paper) {
  const json = JSON.stringify({ paper, cv: JSON.parse(writeCv(sharedPart(cv))) });
  return `${VERSION}.${toBase64Url(await through(new TextEncoder().encode(json), new CompressionStream("deflate-raw")))}`;
}
export const shareLink = async (origin: string, cv: Cv, paper: Paper) => `${origin}${SHARE_PATH}#${await packCv(cv, paper)}`;

/** Read a link's # part. A link is untrusted: everything in it is checked as a CV file would be. */
export async function unpackCv(hash: string): Promise<Shared> {
  const code = hash.replace(/^#/, "");
  if (!code) throw new ShareError(later("This link has no CV in it. Ask the person who sent it for the whole link."));
  const dot = code.indexOf("."), version = code.slice(0, dot);
  if (dot < 1) throw broken();
  if (version !== VERSION) throw new ShareError(later("This link was made by a newer version of FrameLab. Reload the page, then open the link again."));
  if (code.length > SHARE_LIMIT * 4) throw broken();
  let value: unknown;
  try {
    const bytes = await through(fromBase64Url(code.slice(dot + 1)), new DecompressionStream("deflate-raw"), UNPACKED_LIMIT);
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (error) { throw error instanceof ShareError ? error : broken(); }
  if (typeof value !== "object" || value === null) throw broken();
  const { paper, cv } = value as { paper?: unknown; cv?: unknown };
  if (paper !== "a4" && paper !== "letter") throw broken();
  try { return { paper, cv: sharedPart(parseCv(cv)) }; }
  catch { throw broken(); }
}
