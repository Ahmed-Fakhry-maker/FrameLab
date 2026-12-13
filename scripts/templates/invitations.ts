import type { Definition } from "./dsl.ts";
import { blush, clay, cobalt, coral, forest, lemon, night, plum, stone, teal } from "./themes.ts";

// 5:7 invitations.
export const invitations: Definition[] = [
  {
    id: "invite-garden-wedding", name: "Garden wedding", tags: ["wedding", "floral", "elegant", "save the date"], theme: forest,
    async draw(s) {
      s.box(50, 50, 900, 1300, null, { stroke: "secondary", strokeWidth: 3, name: "Border" });
      s.box(66, 66, 868, 1268, null, { stroke: "secondary", strokeWidth: 1, name: "Inner border" });
      const sprig = "M0 0C-24 -34 -24 -78 0 -112C24 -78 24 -34 0 0Z";
      for (let i = -3; i <= 3; i++) s.path(sprig, 500 + i * 52 - 18, 176 + Math.abs(i) * 16, i % 2 ? "secondary" : "primary", { angle: i * 20, name: `Leaf ${i + 4}` });
      s.stack(130, 396, 740, [
        ["Together with their families", { size: 30 }],
        ["Amara\n& Jonah", { size: 142, font: "heading", color: "primary", line: 0.98, gap: 30 }],
        ["invite you to celebrate their wedding", { size: 30, gap: 30 }],
        { rule: 90, gap: 40, color: "accent", weight: 2 },
        ["Saturday 14 June, 3 pm", { size: 42, font: "heading", color: "primary", gap: 40 }],
        ["The Walled Garden, Elm House", { size: 30, gap: 10 }],
      ], "top", "center");
      s.text("Dinner and dancing to follow", 130, 1236, 740, { size: 26, align: "center" });
    },
  },
  {
    id: "invite-birthday", name: "Bright birthday", tags: ["birthday", "party", "fun", "kids", "confetti"], theme: lemon,
    draw(s) {
      const marks: [number, number, "accent" | "primary" | "secondary"][] = [[90, 120, "accent"], [870, 90, "primary"], [940, 400, "accent"], [60, 520, "secondary"], [930, 820, "secondary"], [80, 980, "accent"], [900, 1260, "accent"], [190, 1310, "primary"], [520, 70, "secondary"]];
      marks.forEach(([x, y, color], i) => i % 3 === 0 ? s.circle(x, y, 34, color, { name: "Confetti" })
        : i % 3 === 1 ? s.box(x - 30, y - 30, 60, 60, color, { angle: 18, name: "Confetti" })
          : s.burst(x, y, 46, 5, 0.46, color, { name: "Confetti" }));
      s.stack(110, 650, 780, [
        ["MILO IS", { size: 110, font: "heading", color: "primary" }],
        ["SEVEN", { size: 330, font: "heading", color: "accent", line: 0.86, gap: -6 }],
        ["Cake, races, and a very serious treasure hunt", { size: 40, weight: "700", gap: 6, width: 640 }],
      ], "middle", "center");
      s.box(170, 1010, 660, 170, "primary", { round: 24, name: "Details" });
      s.text("Sunday 8 March, 2 pm\n12 Willow Close", 200, 1044, 600, { size: 38, color: "background", align: "center", line: 1.3 });
    },
  },
  {
    id: "invite-dinner", name: "Supper club", tags: ["dinner", "food", "supper", "friends", "dark"], theme: plum,
    draw(s) {
      s.fill("primary");
      s.circle(500, 520, 330, "accent", { name: "Plate" });
      s.circle(500, 520, 236, "primary", { name: "Plate center" });
      s.text("Supper\nclub", 100, 388, 800, { size: 130, font: "heading", color: "background", align: "center", line: 0.94 });
      s.stack(150, 930, 700, [
        ["Five courses,\none long table, no phones", { size: 44, font: "heading", color: "background", line: 1.2 }],
        ["Friday 21 November, 7.30 pm", { size: 32, color: "secondary", gap: 32 }],
        ["Flat 3, 40 Arbour Road", { size: 32, color: "secondary", gap: 8 }],
        ["Tell Noor what you cannot eat", { size: 28, color: "background", gap: 46 }],
      ], "top", "center");
    },
  },
  {
    id: "invite-baby", name: "Little one", tags: ["baby shower", "baby", "soft", "family"], theme: blush,
    draw(s) {
      s.path("M0 700L0 350A350 350 0 0 1 700 350L700 700Z", 150, 120, "secondary", { name: "Rainbow outer" });
      s.path("M0 570L0 285A285 285 0 0 1 570 285L570 570Z", 215, 250, "background", { name: "Rainbow gap" });
      s.path("M0 520L0 260A260 260 0 0 1 520 260L520 520Z", 240, 300, "accent", { name: "Rainbow middle", opacity: 0.75 });
      s.path("M0 390L0 195A195 195 0 0 1 390 195L390 390Z", 305, 430, "background", { name: "Rainbow gap" });
      s.path("M0 340L0 170A170 170 0 0 1 340 170L340 340Z", 330, 480, "primary", { name: "Rainbow inner", opacity: 0.85 });
      s.stack(110, 880, 780, [
        ["A little one\nis on the way", { size: 78, font: "heading", color: "primary", line: 1.06 }],
        ["Join us for a baby shower for Priya", { size: 33, gap: 22 }],
        ["Sunday 4 May at 1 pm, the Rowe house", { size: 33, weight: "700", gap: 34 }],
      ], "top", "center");
    },
  },
  {
    id: "invite-gala", name: "Winter gala", tags: ["gala", "formal", "charity", "winter", "evening"], theme: night,
    draw(s) {
      s.burst(500, 360, 250, 24, 0.3, "accent", { name: "Star" });
      s.circle(500, 360, 62, "background", { name: "Star center" });
      s.stack(100, 680, 800, [
        ["THE", { size: 34, spacing: 400, color: "accent" }],
        ["Winter Gala", { size: 138, font: "DM Serif Display", color: "primary", line: 1, gap: 10 }],
        ["An evening of music in support of the Harbour Shelter", { size: 34, gap: 22, width: 640, line: 1.32 }],
      ], "top", "center");
      s.box(100, 1124, 800, 2, "accent", { name: "Rule" });
      s.text("Saturday 6 December\n7 pm until midnight", 100, 1160, 390, { size: 30, line: 1.4 });
      s.text("The Glasshouse\nBlack tie", 510, 1160, 390, { size: 30, line: 1.4, align: "right" });
    },
  },
  {
    id: "invite-housewarming", name: "Housewarming", tags: ["house", "home", "party", "moving", "friends"], theme: coral,
    draw(s) {
      s.fill("secondary");
      s.box(220, 640, 560, 460, "primary", { name: "House" });
      s.path("M0 260L340 0L680 260Z", 160, 392, "accent", { name: "Roof" });
      s.box(660, 410, 70, 160, "accent", { name: "Chimney" });
      s.arch(430, 840, 140, 260, "background", { name: "Door" });
      s.box(290, 730, 110, 110, "background", { name: "Window" });
      s.box(600, 730, 110, 110, "background", { name: "Window" });
      s.circle(545, 980, 8, "accent", { name: "Door handle" });
      s.box(0, 1100, 1000, 300, "accent", { name: "Ground" });
      s.text("We finally\nunpacked", 60, 70, 880, { size: 136, font: "heading", weight: "700", color: "primary", align: "center", line: 0.96, spacing: -40 });
      s.stack(100, 1250, 800, [
        ["Come and see the new place", { size: 46, weight: "700", color: "background" }],
        ["Saturday from 4 pm, 9 Larch Avenue", { size: 34, color: "background", gap: 12 }],
      ], "middle", "center");
    },
  },
  {
    id: "invite-minimal", name: "Quiet ceremony", tags: ["wedding", "minimal", "modern", "elegant"], theme: stone,
    draw(s) {
      s.text("Ines", 80, 90, 840, { size: 250, font: "heading", color: "primary", line: 0.95, spacing: -50 });
      s.text("Theo", 80, 1030, 840, { size: 250, font: "heading", color: "primary", line: 0.95, spacing: -50, align: "right" });
      s.box(80, 692, 840, 2, "accent", { name: "Rule" });
      s.text("are getting married", 80, 420, 500, { size: 36 });
      s.stack(520, 730, 400, [
        ["20 September", { size: 40, color: "accent" }],
        ["Four o'clock at the stone chapel in Vale", { size: 32, gap: 10, line: 1.36 }],
      ]);
      s.text("Kindly reply by the first of August", 80, 750, 330, { size: 28, line: 1.4 });
    },
  },
  {
    id: "invite-graduation", name: "She did it", tags: ["graduation", "school", "celebration", "party"], theme: cobalt,
    draw(s) {
      s.box(0, 0, 1000, 820, "primary", { name: "Top panel" });
      s.path("M0 130L330 0L660 130L330 260Z", 170, 190, "accent", { name: "Cap top" });
      s.path("M0 0L0 130C70 200 250 200 320 130L320 0L160 63Z", 340, 372, "secondary", { name: "Cap base" });
      s.box(792, 322, 10, 210, "accent", { name: "Tassel cord" });
      s.circle(797, 548, 24, "accent", { name: "Tassel" });
      s.text("She did it", 60, 610, 880, { size: 168, font: "heading", weight: "700", color: "background", align: "center", spacing: -45, line: 1 });
      s.stack(110, 1110, 780, [
        ["Leila Haddad, marine biologist", { size: 46, weight: "700", color: "primary" }],
        ["Join us for lunch, a few speeches, and far too many photographs.", { size: 34, gap: 18, line: 1.34 }],
        ["Saturday 12 July at noon, Pier Cafe", { size: 36, weight: "700", gap: 40 }],
      ], "middle", "center");
    },
  },
  {
    id: "invite-anniversary", name: "Fifty years", tags: ["anniversary", "family", "celebration", "gold"], theme: clay,
    draw(s) {
      s.image("still-life", 0, 0, 1000, 720, { focal: { x: 0.5, y: 0.5 } });
      s.circle(500, 720, 170, "accent", { name: "Seal" });
      s.text("50", 340, 628, 320, { size: 170, font: "heading", color: "primary", align: "center", line: 1 });
      s.stack(100, 930, 800, [
        ["Fifty years\nof Ruth & Sam", { size: 82, font: "heading", color: "primary", line: 1.04 }],
        ["Lunch in the garden, Sunday 17 August", { size: 34, gap: 24 }],
        ["Please bring a photograph and a story", { size: 30, gap: 14 }],
      ], "top", "center");
    },
  },
  {
    id: "invite-opening", name: "Opening night", tags: ["opening", "gallery", "art", "launch", "reception"], theme: teal,
    draw(s) {
      s.image("cutouts", 0, 0, 400, 1400, { focal: { x: 0.2, y: 0.5 }, name: "Artwork strip" });
      s.logo(820, 80, 100);
      s.stack(460, 440, 460, [
        ["Opening night", { size: 120, font: "heading", color: "primary", line: 0.98 }],
        { rule: 110, gap: 36, weight: 5 },
        ["New work on paper by twelve local artists", { size: 38, gap: 36, line: 1.3 }],
      ]);
      s.stack(460, 1320, 460, [
        ["Thursday 2 October\n6 to 9 pm", { size: 36, weight: "700", line: 1.3 }],
        ["Northgate Gallery\nDrinks and small plates", { size: 32, gap: 18, line: 1.36 }],
      ], "bottom");
    },
  },
];
for (const invitation of invitations) invitation.size = { width: 1000, height: 1400 };
