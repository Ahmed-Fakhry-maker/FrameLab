// What AI writing help accepts, answers, and allows. The editor can use this file too, so it has no server code.

/** @typedef {"improve" | "shorten" | "letter"} WriteKind */
/**
 * What the editor sends. Leave out the person's name, contact details, links, and photo.
 * @typedef {object} WriteRequest
 * @property {WriteKind} kind improve: one bullet. shorten: a profile. letter: a draft from the CV.
 * @property {string} person A random ID this browser made up (crypto.randomUUID), only for counting requests.
 * @property {"en" | "ar"} language The CV's language.
 * @property {string} text The bullet, the profile, or the CV's text.
 * @property {string} [role] The job the text is about, or the job a letter is for.
 * @property {string} [company] Who a letter is for.
 * @property {string} [advert] The job advert a letter answers.
 */
/** @typedef {{ text: string, left: number }} WriteAnswer A letter's paragraphs are separated by a new line. `left` is what remains today. */
/**
 * invalid: not a request this accepts. origin: sent from another website. declined: the model would not answer.
 * limit: today's requests are used up, for this person or for their network. unavailable: try again later.
 * @typedef {{ error: "invalid" | "origin" | "declined" | "unavailable" } | { error: "limit", scope: "person" | "network", resets: string }} WriteProblem
 */

export const WRITE_PATH = "/api/write";
/** Requests a day, for one person and for everyone behind one internet address. */
export const PERSON_LIMIT = 20, NETWORK_LIMIT = 100;
/** The longest text each kind of request takes, in characters. */
export const textLimits = { improve: 1000, shorten: 4000, letter: 20000 };
export const ADVERT_LIMIT = 10000, NAME_LIMIT = 200;
