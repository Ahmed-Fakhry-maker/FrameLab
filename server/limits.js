// Counting requests, so that one person or one network cannot use up AI writing help for everyone.
import { createHmac } from "node:crypto";
import { NETWORK_LIMIT, PERSON_LIMIT } from "./rules.js";

/**
 * Keeps numbers that go up. `add` counts one more under each key and says how many there are now,
 * and `back` takes one away again. Every key is forgotten after `seconds`.
 * @typedef {{ add: (keys: string[], seconds: number) => Promise<number[]>, back: (keys: string[]) => Promise<void> }} Counter
 */
/** @typedef {{ left: number, back: () => Promise<void> } | { scope: "person" | "network", resets: string }} Turn */

/**
 * One network, as a scrambled name that cannot be turned back into an address. IPv6 gives each home
 * many addresses that start alike, so only that start counts.
 * @param {string} address @param {string} secret @param {string} day
 */
export function networkName(address, secret, day) {
  const short = address.includes(":") && !address.includes(".") ? ipv6Start(address) : address;
  return createHmac("sha256", secret).update(`framelab-network ${day} ${short}`).digest("base64url").slice(0, 22);
}
/** The first four groups of an IPv6 address, written out in full. @param {string} address */
function ipv6Start(address) {
  const [start, end] = address.toLowerCase().split("::"), before = start.split(":").filter(Boolean), after = end?.split(":").filter(Boolean) ?? [];
  const zeros = end === undefined ? [] : Array(Math.max(0, 8 - before.length - after.length)).fill("0");
  return [...before, ...zeros, ...after].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/**
 * Take one of today's requests, or say why there are none. Days change at midnight UTC.
 * @param {Counter} counter @param {{ person: string, address: string, secret: string, now: Date }} from @returns {Promise<Turn>}
 */
export async function takeTurn(counter, { person, address, secret, now }) {
  const day = now.toISOString().slice(0, 10), midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const keys = [`ai:${day}:person:${person}`, `ai:${day}:network:${networkName(address, secret, day)}`];
  const [mine, all] = await counter.add(keys, Math.max(60, Math.ceil((midnight.getTime() - now.getTime()) / 1000)));
  const scope = mine > PERSON_LIMIT ? "person" : all > NETWORK_LIMIT ? "network" : undefined;
  // A refused request is not counted, so one person who keeps trying does not use up their network's share.
  if (scope) { await counter.back(keys); return { scope, resets: midnight.toISOString() }; }
  return { left: Math.min(PERSON_LIMIT - mine, NETWORK_LIMIT - all), back: () => counter.back(keys) };
}

/** Counts in Upstash Redis, over its web address. @param {string} url @param {string} token @param {typeof fetch} [get] @returns {Counter} */
export function redisCounter(url, token, get = fetch) {
  /** @param {(string | number)[][]} commands @returns {Promise<number[]>} */
  const run = async (commands) => {
    const response = await get(`${url.replace(/\/+$/, "")}/multi-exec`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands), signal: AbortSignal.timeout(4000),
    });
    const results = await response.json();
    if (!response.ok || !Array.isArray(results) || results.length !== commands.length || results.some((item) => !Number.isInteger(item?.result)))
      throw new Error(`The counter answered ${response.status} with something unexpected`);
    return results.map(({ result }) => result);
  };
  return {
    add: async (keys, seconds) => (await run(keys.flatMap((key) => [["INCR", key], ["EXPIRE", key, seconds]]))).filter((_, index) => index % 2 === 0),
    back: async (keys) => { await run(keys.map((key) => ["DECR", key])); },
  };
}

/** Counts in memory, for tests and local use. @returns {Counter & { counts: Map<string, number> }} */
export function memoryCounter() {
  /** @type {Map<string, number>} */
  const counts = new Map();
  /** @param {string[]} keys @param {number} by */
  const change = (keys, by) => keys.map((key) => { const next = (counts.get(key) ?? 0) + by; counts.set(key, next); return next; });
  return { counts, add: async (keys) => change(keys, 1), back: async (keys) => { change(keys, -1); } };
}
