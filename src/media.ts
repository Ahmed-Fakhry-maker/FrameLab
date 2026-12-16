// Adds sound and video files. A video is placed as a picture of its first moment, which is
// what the editor and every export show. The video itself plays while presenting.
import { addAsset } from "./assets.ts";
import { ASSET } from "./schema.ts";

/** Leaves room for the rest of the project in a 200 MB project file, where media takes a third more space. */
export const MEDIA_LIMIT = 100 * 1024 * 1024;
export class MediaError extends Error {}
const types: Record<string, string> = {
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", flac: "audio/flac",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", ogv: "video/ogg",
};
export const isVideo = (file: File) => file.type.startsWith("video/") || (!file.type && !!types[ending(file)]?.startsWith("video/"));
const ending = (file: File) => file.name.split(".").at(-1)!.toLowerCase();

function labelled(file: File, kind: "audio" | "video") {
  if (file.size > MEDIA_LIMIT) throw new MediaError(`This file is ${Math.round(file.size / 1024 / 1024)} MB. Sound and video can be up to 100 MB.`);
  // Codec lists can contain commas, which would break the media apart inside a project file.
  const type = file.type.startsWith(`${kind}/`) ? file.type.split(";")[0] : types[ending(file)];
  if (!type?.startsWith(`${kind}/`)) throw new MediaError(kind === "audio" ? "Choose a sound file, such as MP3 or WAV." : "Choose a video file, such as MP4 or WebM.");
  return file.type === type ? file : new Blob([file], { type });
}
/** Wait for an event, giving up when the browser cannot read the file. */
const when = (media: HTMLMediaElement, event: string) => new Promise<void>((resolve, reject) => {
  const fail = () => reject(new MediaError("This browser cannot play this file. Try MP4 or WebM for video, and MP3 or WAV for sound."));
  const timer = setTimeout(fail, 20_000);
  media.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
  media.addEventListener("error", () => { clearTimeout(timer); fail(); }, { once: true });
});

export async function addSound(file: File) {
  const blob = labelled(file, "audio"), url = URL.createObjectURL(blob), sound = new Audio();
  try {
    const ready = when(sound, "loadedmetadata");
    sound.src = url;
    await ready;
    return { src: ASSET + await addAsset(blob), name: file.name.slice(0, 200) };
  } finally { URL.revokeObjectURL(url); }
}
export async function addVideo(file: File) {
  const blob = labelled(file, "video"), url = URL.createObjectURL(blob), video = document.createElement("video");
  Object.assign(video, { muted: true, playsInline: true, preload: "auto" });
  try {
    const ready = when(video, "loadeddata");
    video.src = url;
    await ready;
    // Many videos open on a black frame, so look slightly further in.
    const sought = when(video, "seeked");
    video.currentTime = Number.isFinite(video.duration) ? Math.min(0.5, video.duration / 2) : 0.1;
    await sought;
    const { videoWidth, videoHeight } = video, scale = Math.min(1, 1920 / Math.max(videoWidth, videoHeight, 1));
    const picture = Object.assign(document.createElement("canvas"), { width: Math.round(videoWidth * scale), height: Math.round(videoHeight * scale) });
    if (!picture.width || !picture.height) throw new MediaError("This file has no picture. Add it as a sound instead.");
    picture.getContext("2d")?.drawImage(video, 0, 0, picture.width, picture.height);
    const still = await new Promise<Blob | null>((resolve) => picture.toBlob(resolve, "image/jpeg", 0.9));
    if (!still) throw new MediaError("This video could not be opened.");
    return { still, video: { src: ASSET + await addAsset(blob), name: file.name.slice(0, 200) } };
  } finally {
    video.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
