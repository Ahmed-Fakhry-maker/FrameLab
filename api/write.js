// The address AI writing help is asked at. Vercel runs this file; everything it does is in ../server.
// Without its keys it says it is unavailable, and the rest of FrameLab works as before.
import { claude } from "../server/claude.js";
import { redisCounter } from "../server/limits.js";
import { createWriter, unavailable } from "../server/writer.js";

export const config = { maxDuration: 60 };

const { ANTHROPIC_API_KEY: key, KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
const write = key && url && token ? createWriter({ ask: claude(key), counter: redisCounter(url, token), secret: key }) : undefined;

/** @param {Request} request */
export const POST = (request) => write ? write(request) : unavailable();
