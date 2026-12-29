import { useEffect, useRef, useState } from "react";
import { askForHelp } from "./writing";
import type { Ask, Reply, Spot } from "./writing";

/**
 * Whether AI writing help shows. It sends text away, so it stays off until someone turns it on.
 * While developing it is always on, since a stand-in answers there.
 */
export function writingOn() {
  if (import.meta.env.DEV) return true;
  try { return localStorage.getItem("framelab-writing") === "on"; } catch { return false; }
}
/** One question, and its answer once it has come. */
export type Help = { ask: Ask; spot: Spot; reply?: Reply };
export function useWriting() {
  const [help, setHelp] = useState<Help | null>(null), running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const start = async (ask: Ask, spot: Spot) => {
    running.current?.abort();
    const run = running.current = new AbortController();
    setHelp({ ask, spot });
    const reply = await askForHelp(ask, run.signal);
    if (!run.signal.aborted) setHelp({ ask, spot, reply });
  };
  const close = () => { running.current?.abort(); setHelp(null); };
  return { help, start, close };
}
