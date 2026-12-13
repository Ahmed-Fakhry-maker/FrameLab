import type { Definition } from "./dsl.ts";
import { berry, clay, cobalt, coral, forest, ink, lemon, mono, night, teal } from "./themes.ts";

// 3:4 posters.
export const posters: Definition[] = [
  {
    id: "poster-jazz", name: "Late jazz", tags: ["music", "concert", "jazz", "event", "gig"], theme: night,
    draw(s) {
      s.circle(820, 520, 440, "accent", { name: "Moon" });
      for (let i = 0; i < 7; i++) s.box(90 + i * 62, 130 + i * 40, 26, 760 - i * 80, "primary", { name: `String ${i + 1}`, round: 13 });
      s.text("Late\njazz", 80, 950, 590, { size: 280, font: "heading", weight: "700", color: "primary", line: 0.84, spacing: -70 });
      s.text("Three trios in a small room", 700, 1090, 420, { size: 42, line: 1.2 });
      s.text("Thursdays from 9 pm\nThe Cellar, 4 Mill Lane", 700, 1350, 420, { size: 32, color: "accent", line: 1.36 });
    },
  },
  {
    id: "poster-exhibition", name: "Cut and paste", tags: ["art", "exhibition", "gallery", "museum"], theme: teal,
    draw(s) {
      s.image("cutouts", 0, 0, 1200, 1080, { name: "Cut paper artwork" });
      s.stack(80, 1130, 1040, [
        ["Cut & paste", { size: 170, font: "heading", color: "primary", line: 0.98, spacing: -10 }],
        ["A century of paper art", { size: 46, gap: 8 }],
      ]);
      s.text("4 March to 22 June", 80, 1486, 560, { size: 32, weight: "700" });
      s.text("Northgate Gallery", 660, 1486, 460, { size: 32, align: "right" });
    },
  },
  {
    id: "poster-film", name: "Film club", tags: ["film", "cinema", "movie", "club", "screening"], theme: coral,
    draw(s) {
      s.image("coast", 0, 0, 1200, 1600, { name: "Sunset over water" });
      s.box(0, 1240, 1200, 360, "text", { opacity: 0.72, name: "Caption panel" });
      s.text("FILM CLUB PRESENTS", 80, 90, 1040, { size: 32, weight: "700", color: "background", spacing: 260, align: "center" });
      s.text("The long\nway home", 80, 190, 1040, { size: 200, font: "DM Serif Display", color: "background", line: 0.94, align: "center" });
      s.stack(150, 1420, 900, [
        ["A lighthouse keeper, a borrowed boat, and one last tide.", { size: 40, color: "background", line: 1.3 }],
        ["Sunday 7 pm, free entry", { size: 34, weight: "700", color: "secondary", gap: 26 }],
      ], "middle", "center");
    },
  },
  {
    id: "poster-market", name: "Farmers market", tags: ["market", "food", "local", "community", "fruit"], theme: lemon,
    draw(s) {
      s.image("citrus", 60, 60, 1080, 800, { focal: { x: 0.45, y: 0.5 } });
      s.text("FARMERS\nMARKET", 60, 872, 1080, { size: 268, font: "heading", line: 0.82, color: "primary" });
      s.box(60, 1430, 1080, 110, "accent", { name: "Info band" });
      s.text("SATURDAYS, 8 TO 1", 96, 1456, 600, { size: 56, font: "heading", color: "background" });
      s.text("Town square", 700, 1462, 404, { size: 40, weight: "700", align: "right", color: "background" });
    },
  },
  {
    id: "poster-type", name: "Swiss grid", tags: ["typography", "conference", "design", "minimal", "bold"], theme: mono,
    draw(s) {
      s.fill("#e2231a");
      s.text("GRID", 60, 10, 1080, { size: 540, font: "heading", weight: "700", color: "background", line: 0.9, spacing: -40 });
      s.text("SYSTEM", 60, 620, 1080, { size: 330, font: "heading", weight: "700", color: "text", line: 0.9, spacing: -20 });
      s.box(60, 1050, 1080, 6, "background", { name: "Rule" });
      const columns = ["Two days of talks on order, rhythm, and white space.", "Twelve speakers from print, screens, and signage.", "12 and 13 May\nKunsthal West\nDoors at 9"];
      columns.forEach((copy, i) => s.text(copy, 60 + i * 370, 1100, 340, { size: 34, color: "background", line: 1.26 }));
      s.logo(60, 1440, 96, { light: true });
    },
  },
  {
    id: "poster-run", name: "City run", tags: ["sport", "running", "race", "fitness", "charity"], theme: cobalt,
    draw(s) {
      s.fill("primary");
      for (let i = 0; i < 6; i++)
        s.path("M0 0L760 0L560 120L-200 120Z", 260 + i * 70, 690 + i * 82, i % 2 ? "accent" : "secondary", { name: `Stripe ${i + 1}`, scaleY: 0.5 });
      s.text("RUN THE\nCITY", 70, 70, 1060, { size: 270, font: "heading", weight: "700", color: "background", line: 0.88, spacing: -55 });
      s.text("10K", 70, 1150, 660, { size: 330, font: "heading", weight: "700", color: "accent", line: 0.9, spacing: -60 });
      s.stack(760, 1500, 370, [
        ["Sunday 21 September", { size: 38, weight: "700", color: "background", line: 1.2 }],
        ["Start and finish at River Park. Every entry funds a youth club.", { size: 29, color: "background", gap: 14, line: 1.34 }],
      ], "bottom");
    },
  },
  {
    id: "poster-garden", name: "Plant swap", tags: ["plants", "garden", "community", "swap", "nature"], theme: forest,
    draw(s) {
      s.arch(180, 330, 840, 1270, "secondary", { name: "Arch backdrop", opacity: 0.45 });
      s.image("botanical", 260, 560, 680, 1040, { blend: "multiply", focal: { x: 0.5, y: 0.55 }, arch: true, name: "Plant photo" });
      s.text("Plant swap", 60, 70, 1080, { size: 220, font: "heading", color: "primary", align: "center", line: 1, spacing: -35 });
      s.box(0, 1400, 1200, 200, "primary", { name: "Footer" });
      s.text("Bring a cutting,\ntake a cutting", 80, 1446, 500, { size: 42, color: "background", line: 1.2 });
      s.text("Saturday 10 May, 2 pm\nLibrary courtyard", 620, 1446, 500, { size: 38, color: "background", line: 1.3, align: "right" });
    },
  },
  {
    id: "poster-lecture", name: "Public lecture", tags: ["talk", "lecture", "education", "university", "speaker"], theme: ink,
    draw(s) {
      s.image("portrait-sage", 480, 0, 720, 1010, { focal: { x: 0.5, y: 0.5 } });
      s.box(0, 0, 480, 1010, "accent", { name: "Side panel" });
      s.text("Public\nlecture", 60, 70, 390, { size: 92, font: "heading", weight: "700", line: 0.98, spacing: -30 });
      s.text("Free and open to all. Tea served afterwards.", 60, 800, 350, { size: 34, line: 1.3 });
      s.stack(60, 1070, 1080, [
        ["What rivers remember", { size: 134, font: "heading", weight: "700", line: 0.95, spacing: -50 }],
        ["Dr. Elias Moreau on floods, maps, and listening to water", { size: 37, gap: 26 }],
      ]);
      s.text("Tuesday 6.30 pm, Hall B", 60, 1500, 700, { size: 34, weight: "700", color: "accent" });
    },
  },
  {
    id: "poster-bakery", name: "Fresh bread", tags: ["bakery", "food", "shop", "opening", "bread"], theme: clay,
    draw(s) {
      s.fill("accent");
      s.circle(600, 760, 470, "background", { name: "Plate" });
      s.circle(600, 760, 420, null, { stroke: "secondary", strokeWidth: 5, name: "Plate ring" });
      s.path("M40 210C10 90 150 20 330 20C510 20 650 90 620 210C640 300 560 330 480 330L180 330C100 330 20 300 40 210Z", 310, 600, "primary", { name: "Loaf" });
      for (let i = 0; i < 4; i++) s.path("M0 100C30 60 40 30 34 0C64 34 60 74 30 108Z", 410 + i * 104, 650, "secondary", { name: `Score ${i + 1}` });
      s.text("Warm from six", 60, 76, 1080, { size: 144, font: "heading", color: "primary", align: "center", line: 1 });
      s.stack(150, 1300, 900, [
        ["Sourdough, rye, and the good buns", { size: 58, font: "heading", color: "primary" }],
        ["Opening Saturday at 18 Orchard Street", { size: 36, gap: 18, color: "text" }],
      ], "top", "center");
    },
  },
  {
    id: "poster-dance", name: "Dance all night", tags: ["party", "dance", "club", "night", "music"], theme: berry,
    draw(s) {
      s.fill("primary");
      const colors = ["accent", "secondary", "background"] as const;
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        const x = col * 400, y = row * 300, color = colors[(row + col) % 3];
        if ((row * 2 + col) % 4 === 0) s.circle(x + 200, y + 150, 150, color, { name: "Dot" });
        else if ((row + col * 2) % 3 === 0) s.path("M0 0L300 0L300 300Z", x + 50, y, color, { name: "Wedge" });
        else s.path("M0 150A150 150 0 0 1 300 150Z", x + 50, y + 75, color, { name: "Half circle" });
      }
      s.box(0, 1200, 1200, 400, "text", { name: "Title band" });
      s.text("DANCE ALL NIGHT", 60, 1250, 1080, { size: 138, font: "heading", weight: "700", color: "accent", line: 1, align: "center" });
      s.text("Friday, 10 pm till late. The Old Press, entrance on Bridge Street.", 110, 1462, 980, { size: 34, color: "background", align: "center" });
    },
  },
];
for (const poster of posters) poster.size = { width: 1200, height: 1600 };
