// Runs the slow photo work away from the page, so the editor keeps responding.
import { edgeColors, findSubject, refineSubject } from "./cutout.ts";
import type { Pixels } from "./cutout.ts";
import { erase } from "./erase.ts";
import type { Patch } from "./erase.ts";

export type PhotoTasks = {
  find: { input: { pixels: Pixels }; output: Uint8ClampedArray };
  refine: { input: { pixels: Pixels; current: Uint8ClampedArray; hints: Uint8Array; stroke: Uint8Array }; output: Uint8ClampedArray };
  edge: { input: { pixels: Pixels; alpha: Uint8ClampedArray }; output: Uint8ClampedArray };
  erase: { input: { pixels: Pixels; painted: Uint8Array }; output: Patch | null };
};
export type PhotoRequest = { [Name in keyof PhotoTasks]: { task: Name } & PhotoTasks[Name]["input"] }[keyof PhotoTasks];
export type PhotoReply = { progress: number } | { result: PhotoTasks[keyof PhotoTasks]["output"] } | { error: string };

const reply = (message: PhotoReply) => postMessage(message);
addEventListener("message", ({ data }: MessageEvent<PhotoRequest>) => {
  try {
    reply({ result: data.task === "find" ? findSubject(data.pixels)
      : data.task === "refine" ? refineSubject(data.pixels, data.current, data.hints, data.stroke)
      : data.task === "edge" ? edgeColors(data.pixels, data.alpha)
      : erase(data.pixels, data.painted, (progress) => reply({ progress })) });
  } catch (error) {
    reply({ error: String(error) });
  }
});
