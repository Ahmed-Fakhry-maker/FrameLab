// Checks for CVs shared by link: what goes in, what comes back, and that a damaged or made-up link is refused.
import test from "node:test";
import assert from "node:assert/strict";
import { writeCv } from "../src/cv.ts";
import { sampleCv, sampleIds } from "../src/cvSamples.ts";
import { sampleLetter } from "../src/letterSamples.ts";
import { packCv, shareLink, SHARE_LIMIT, ShareError, sharedPart, unpackCv } from "../src/share.ts";

const pack = async (value) => {
  const bytes = new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));
  const packed = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  return `1.${Buffer.from(packed).toString("base64url")}`;
};
const refused = async (hash, words) => {
  await assert.rejects(unpackCv(hash), (error) => error instanceof ShareError && words.test(error.message), hash.slice(0, 40));
};

test("every sample CV comes back from its link as it was, without photo, letters, or sample mark", async () => {
  for (const id of [...sampleIds, "arabic"]) {
    const cv = { ...sampleCv(id), letters: [sampleLetter("cv-classic")], person: { ...sampleCv(id).person, photo: { src: "asset:abc", width: 10, height: 10 } } };
    const { cv: back, paper } = await unpackCv(`#${await packCv(cv, "letter")}`);
    assert.equal(paper, "letter");
    assert.equal(writeCv(back), writeCv(sharedPart(cv)), id);
    assert.equal(back.person.photo, undefined);
    assert.equal(back.letters, undefined);
    assert.equal(back.sample, undefined);
  }
});

test("links stay well under the limit, and point at the viewer with the CV after the #", async () => {
  for (const id of [...sampleIds, "arabic"]) {
    const link = await shareLink("https://example.com", sampleCv(id), "a4");
    assert.ok(link.startsWith("https://example.com/view/#1."), link.slice(0, 40));
    assert.ok(link.length < SHARE_LIMIT / 2, `${id}: ${link.length}`);
    assert.ok(!link.includes(sampleCv(id).person.name.split(" ")[0]), "the name is not readable in the link");
  }
});

test("damaged, changed, or made-up links are refused with a clear message", async () => {
  const good = await packCv(sampleCv("cv-classic"), "a4");
  await refused("", /no CV in it/);
  await refused("#", /no CV in it/);
  await refused("#9." + good.slice(2), /newer version/);
  await refused("#" + good.slice(2), /broken or incomplete/);
  await refused("#1.abc$def", /broken or incomplete/);
  await refused("#" + good.slice(0, good.length / 2), /broken or incomplete/);
  await refused("#1." + Buffer.from("not packed at all").toString("base64url"), /broken or incomplete/);
  await refused(await pack("not json"), /broken or incomplete/);
  await refused(await pack({ paper: "a4" }), /broken or incomplete/);
  await refused(await pack({ paper: "a3", cv: JSON.parse(writeCv(sampleCv("cv-classic"))) }), /broken or incomplete/);
  await refused(await pack({ paper: "a4", cv: { sections: "none" } }), /broken or incomplete/);
  // A small link that unpacks to something huge.
  await refused(await pack(`{"paper":"a4","cv":"${"a".repeat(2_000_000)}"}`), /broken or incomplete/);
});

test("what comes out of a link is checked like any CV file: too much is refused, the rest is cleaned", async () => {
  const cv = JSON.parse(writeCv(sampleCv("cv-classic")));
  await refused(await pack({ paper: "a4", cv: { ...cv, sections: Array.from({ length: 500 }, () => cv.sections[0]) } }), /broken or incomplete/);
  cv.sections = Array.from({ length: 40 }, () => cv.sections[0]);
  cv.person.photo = { src: "https://tracker.example/pixel.png", width: 1, height: 1 };
  cv.sections[0].unknown = "<script>";
  const { cv: back } = await unpackCv(await pack({ paper: "a4", cv }));
  assert.equal(new Set(back.sections.map(({ id }) => id)).size, 40, "every section gets its own id");
  assert.equal(back.person.photo, undefined, "a photo from the web is dropped");
  assert.ok(!JSON.stringify(back).includes("<script>"), "unknown parts are dropped");
});
