// Original illustrations for template picture slots. They are drawn here as SVG
// and rasterized by build-templates.mjs, so they carry no third-party rights.
const random = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const grain = (opacity = 0.16) => `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 1.4 -.35"/></filter><rect width="100%" height="100%" filter="url(#grain)" opacity="${opacity}" style="mix-blend-mode:overlay"/>`;
const svg = (width, height, defs, body, noise) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${body}${grain(noise)}</svg>`;
const fade = (id, stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join("")}</linearGradient>`;
const glow = (id, color, edge = 0) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="${edge}"/></radialGradient>`;
/** A smooth horizon through evenly spaced points, closed at the bottom edge. */
const ridge = (width, height, base, swing, steps, next) => {
  const points = Array.from({ length: steps + 1 }, (_, i) => [i * width / steps, base + (next() - 0.5) * swing]);
  let d = `M0 ${height}L0 ${points[0][1]}`;
  for (let i = 0; i < steps; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1], mid = (x1 + x2) / 2;
    d += `C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
  }
  return `${d}L${width} ${height}Z`;
};
const peaks = (width, height, base, swing, steps, next) => {
  let d = `M0 ${height}L0 ${base}`;
  for (let i = 0; i < steps; i++) {
    const x = (i + 0.5) * width / steps + (next() - 0.5) * 60;
    d += `L${x} ${base - swing * (0.45 + next() * 0.55)}L${(i + 1) * width / steps} ${base - next() * swing * 0.25}`;
  }
  return `${d}L${width} ${height}Z`;
};

function dunes() {
  const W = 1600, H = 1600, next = random(11);
  const layers = [["#f0b183", "#e39a6b"], ["#e08f61", "#cf7849"], ["#c96e42", "#ad5733"], ["#a24e30", "#7f3926"], ["#71301f", "#4f2018"]];
  return svg(W, H, fade("sky", [[0, "#f9d9b4"], [0.6, "#f6bf95"], [1, "#ee9f74"]]) + glow("sun", "#fff3dc", 0) +
    layers.map(([a, b], i) => fade(`d${i}`, [[0, a], [1, b]], 0.6)).join(""),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="1080" cy="520" r="420" fill="url(#sun)" opacity=".8"/><circle cx="1080" cy="520" r="150" fill="#fff6e6"/>` +
    layers.map((_, i) => `<path d="${ridge(W, H, 830 + i * 165, 260 - i * 18, 3 + (i % 2), next)}" fill="url(#d${i})"/>`).join(""));
}
function mountains() {
  const W = 1920, H = 1280, next = random(23);
  const colors = ["#9fb8bd", "#7c9ca5", "#587e8a", "#37606d", "#1d4450", "#0f2d37"];
  return svg(W, H, fade("sky", [[0, "#dfe9e6"], [0.55, "#f3e8d8"], [1, "#e9d5c0"]]) + glow("sun", "#fff8ea", 0) +
    fade("mist", [[0, "#f3e8d8", 0], [1, "#f3e8d8", 0.5]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="560" cy="430" r="360" fill="url(#sun)"/><circle cx="560" cy="430" r="84" fill="#fffaf0"/>` +
    colors.map((color, i) => `<path d="${(i < 4 ? peaks : ridge)(W, H, 620 + i * 118, 300 - i * 34, 4 + i, next)}" fill="${color}"/>${i < 4 ? `<rect y="${560 + i * 118}" width="${W}" height="240" fill="url(#mist)" opacity="${0.55 - i * 0.1}"/>` : ""}`).join(""));
}
function coast() {
  const W = 1600, H = 1600, next = random(5);
  let water = "";
  for (let i = 0; i < 46; i++) {
    const y = 930 + i * i * 0.31 + i * 2, width = 120 + next() * 340 + i * 7, x = 800 - width / 2 + (next() - 0.5) * (90 + i * 12);
    water += `<rect x="${x}" y="${y}" width="${width}" height="${4 + i * 0.35}" rx="4" fill="#ffd9a8" opacity="${0.75 - i * 0.012}"/>`;
  }
  return svg(W, H, fade("sky", [[0, "#34406f"], [0.42, "#a85c86"], [0.75, "#f08a70"], [1, "#ffc48a"]]) +
    fade("sea", [[0, "#c86a72"], [0.2, "#75507f"], [1, "#1f2a4f"]]) + glow("sun", "#ffe9c2", 0),
    `<rect width="${W}" height="920" fill="url(#sky)"/><circle cx="800" cy="850" r="560" fill="url(#sun)" opacity=".75"/><circle cx="800" cy="850" r="170" fill="#fff0d2"/><rect y="915" width="${W}" height="690" fill="url(#sea)"/>${water}<path d="M0 915L0 800C160 770 260 850 420 872C500 885 540 905 600 915Z" fill="#33294f"/><path d="M1600 915L1600 845C1480 820 1390 880 1250 915Z" fill="#453058"/>`);
}
function citrus() {
  const W = 1600, H = 1600, next = random(41);
  const slice = (x, y, r, turn, [rind, pith, flesh, light]) => `<g transform="translate(${x} ${y}) rotate(${turn})"><ellipse cx="${r * 0.08}" cy="${r * 0.12}" rx="${r * 1.02}" ry="${r}" fill="#00000026"/><circle r="${r}" fill="${rind}"/><circle r="${r * 0.91}" fill="${pith}"/>${Array.from({ length: 9 }, (_, i) => `<g transform="rotate(${i * 40})"><path d="M0 ${-r * 0.07}C${r * 0.2} ${-r * 0.45} ${r * 0.28} ${-r * 0.72} ${r * 0.2} ${-r * 0.78}Q0 ${-r * 0.88} ${-r * 0.2} ${-r * 0.78}C${-r * 0.28} ${-r * 0.72} ${-r * 0.2} ${-r * 0.45} 0 ${-r * 0.07}Z" fill="${flesh}"/><path d="M${-r * 0.03} ${-r * 0.3}C${-r * 0.1} ${-r * 0.5} ${-r * 0.13} ${-r * 0.62} ${-r * 0.09} ${-r * 0.7}" stroke="${light}" stroke-width="${r * 0.035}" stroke-linecap="round" fill="none" opacity=".75"/></g>`).join("")}</g>`;
  const orange = ["#f07d1c", "#fff0d4", "#f99a35", "#ffd08c"], lemon = ["#f3c521", "#fffbe2", "#fbdc55", "#fff3ad"], pink = ["#f0765b", "#ffe9de", "#ee5f5f", "#ffb0a6"], lime = ["#6fa13a", "#f3f8dd", "#a5cc5c", "#daeca9"];
  const leaf = (x, y, s, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 0C60 -80 190 -90 280 0C190 90 60 80 0 0Z" fill="#2f6b46"/><path d="M0 0L270 0" stroke="#79a981" stroke-width="5"/></g>`;
  return svg(W, H, fade("bg", [[0, "#fbd9c3"], [1, "#f7c0a4"]], 1),
    `<rect width="${W}" height="${H}" fill="url(#bg)"/>${leaf(620, 420, 1.1, -24)}${leaf(1050, 1010, 1.2, 160)}${leaf(1180, 560, 0.8, 62)}` +
    slice(360, 380, 290, 12, orange) + slice(1190, 330, 220, 40, lime) + slice(900, 760, 270, 5, pink) +
    slice(330, 1110, 240, 28, lemon) + slice(1280, 1190, 310, 16, orange) + slice(720, 1430, 210, 50, lime) + slice(1580, 700, 200, 8, lemon) +
    Array.from({ length: 16 }, () => `<circle cx="${next() * W}" cy="${next() * H}" r="${5 + next() * 9}" fill="#fffaf2" opacity=".8"/>`).join(""), 0.1);
}
function skyline() {
  const W = 1600, H = 2000, next = random(77);
  let city = "";
  for (const [color, lit, base, count, tall] of [["#5b5f8e", "#8e8cb4", 1100, 11, 520], ["#3b4173", "#f2b880", 1280, 9, 560], ["#1e2550", "#ffcf8a", 1520, 7, 560]]) {
    const step = W / count;
    for (let i = 0; i < count; i++) {
      const width = step * (0.82 + next() * 0.16), height = 260 + next() * tall, x = i * step, y = base - height;
      city += `<rect x="${x}" y="${y}" width="${width}" height="${H - y}" fill="${color}"/>`;
      if (next() > 0.55) city += `<rect x="${x + width / 2 - 5}" y="${y - 90}" width="10" height="90" fill="${color}"/>`;
      for (let wy = y + 36; wy < H; wy += 52) for (let wx = x + 22; wx < x + width - 30; wx += 44)
        if (next() > 0.62) city += `<rect x="${wx}" y="${wy}" width="20" height="28" fill="${lit}" opacity="${0.35 + next() * 0.6}"/>`;
    }
  }
  return svg(W, H, fade("sky", [[0, "#1c2148"], [0.45, "#6b4c86"], [0.72, "#e07d7c"], [1, "#f9b78a"]]) + glow("moon", "#ffe8c4", 0),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>${Array.from({ length: 70 }, () => `<circle cx="${next() * W}" cy="${next() * 560}" r="${1.5 + next() * 2.5}" fill="#fff" opacity="${0.3 + next() * 0.6}"/>`).join("")}<circle cx="1180" cy="390" r="260" fill="url(#moon)" opacity=".5"/><circle cx="1180" cy="390" r="96" fill="#fff1d8"/>${city}`);
}
function stillLife() {
  const W = 1600, H = 2000;
  const stem = (d, width = 9) => `<path d="${d}" fill="none" stroke="#5c5a3c" stroke-width="${width}" stroke-linecap="round"/>`;
  const leaf = (x, y, turn, s, color) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" d="M0 0C34 -58 34 -130 0 -190C-34 -130 -34 -58 0 0Z" fill="${color}"/>`;
  const side = [[770, 800, -62], [762, 690, -50], [756, 590, -58], [752, 490, -40], [790, 830, 58], [786, 720, 52], [776, 610, 60], [764, 500, 44], [750, 400, 4]];
  return svg(W, H, fade("wall", [[0, "#ecd9c6"], [1, "#dfc3a9"]], 0.4) + fade("vase", [[0, "#b2573a"], [0.55, "#cf7650"], [1, "#8f4029"]], 1, 0) +
    fade("table", [[0, "#a9785a"], [1, "#8c5d44"]]) + fade("bowl", [[0, "#2f4a44"], [0.6, "#47685f"], [1, "#223732"]], 1, 0),
    `<rect width="${W}" height="${H}" fill="url(#wall)"/><path d="M930 1500L930 620A300 300 0 0 1 1530 620L1530 1500Z" fill="#f4e8da"/><path d="M0 0L520 0L0 900Z" fill="#fff6ea" opacity=".35"/><rect y="1500" width="${W}" height="500" fill="url(#table)"/><ellipse cx="790" cy="1640" rx="420" ry="44" fill="#5a3626" opacity=".35"/>` +
    stem("M778 1010C772 800 760 560 750 390") + stem("M790 1010C850 860 950 760 1050 690", 8) + stem("M765 1010C700 880 600 800 500 760", 8) +
    side.map(([x, y, turn], i) => leaf(x, y, turn, 1.05, i % 2 ? "#6e7b4c" : "#87935e")).join("") +
    [[905, 835, 20], [975, 755, 76], [1050, 690, 48], [930, 800, 96]].map(([x, y, turn], i) => leaf(x, y, turn, 0.92, i % 2 ? "#87935e" : "#5f6d42")).join("") +
    [[640, 852, -20], [575, 800, -78], [500, 760, -50], [610, 820, -100]].map(([x, y, turn], i) => leaf(x, y, turn, 0.92, i % 2 ? "#5f6d42" : "#87935e")).join("") +
    `<path d="M700 1000C690 1090 560 1180 560 1360C560 1540 660 1630 780 1630C900 1630 1000 1540 1000 1360C1000 1180 870 1090 860 1000Z" fill="url(#vase)"/><ellipse cx="780" cy="1000" rx="80" ry="17" fill="#6d2f1f"/><path d="M1070 1480C1080 1600 1140 1650 1230 1650C1320 1650 1380 1600 1390 1480Z" fill="url(#bowl)"/><circle cx="1170" cy="1440" r="72" fill="#e0a044"/><circle cx="1290" cy="1436" r="76" fill="#cf7c35"/><ellipse cx="1230" cy="1480" rx="161" ry="22" fill="#2a433c"/>`);
}
function ribbons() {
  const W = 1920, H = 1280;
  const colors = ["#15243f", "#1d3b6b", "#2b5fa6", "#4b8ed1", "#8cc0e6", "#f2c9a5", "#ee8f67", "#cf4f4c"];
  return svg(W, H, colors.map((color, i) => fade(`r${i}`, [[0, color], [1, colors[Math.min(7, i + 1)]]], 1, 0.4)).join(""),
    `<rect width="${W}" height="${H}" fill="#0e1a30"/>` + colors.map((_, i) => {
      const y = 120 + i * 128;
      return `<path d="M-40 ${y + 260}C420 ${y - 260} 760 ${y + 520} 1200 ${y + 60}S1820 ${y - 260} 1980 ${y + 40}L1980 1400L-40 1400Z" fill="url(#r${i})" opacity=".94"/>`;
    }).join(""), 0.2);
}
function cutouts() {
  const W = 1600, H = 1600;
  const blob = (x, y, s, turn, color, d) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="${d}" fill="#00000022" transform="translate(9 13)"/><path d="${d}" fill="${color}"/></g>`;
  const pair = (y, r) => `M0 ${y}C${r * 0.35} ${y - r * 0.75} ${r} ${y - r * 0.8} ${r * 1.2} ${y - r * 0.75}C${r * 1.15} ${y - r * 0.2} ${r * 0.6} ${y + r * 0.1} 0 ${y}ZM0 ${y}C${-r * 0.35} ${y - r * 0.75} ${-r} ${y - r * 0.8} ${-r * 1.2} ${y - r * 0.75}C${-r * 1.15} ${y - r * 0.2} ${-r * 0.6} ${y + r * 0.1} 0 ${y}Z`;
  const frond = `M-5 10L-3 -300L3 -300L5 10Z${pair(-30, 92)}${pair(-115, 88)}${pair(-200, 74)}M0 -385C34 -345 34 -300 0 -270C-34 -300 -34 -345 0 -385Z`;
  const pebble = "M-160 -40C-150 -150 20 -190 130 -120C230 -50 180 110 60 150C-70 190 -170 90 -160 -40Z";
  const half = "M-180 0A180 180 0 0 1 180 0Z";
  return svg(W, H, "", `<rect width="${W}" height="${H}" fill="#f3e6d2"/>` +
    blob(260, 300, 1.9, 10, "#e8a33d", pebble) + blob(1300, 330, 1.8, 140, "#2f5d62", pebble) + blob(780, 820, 2.5, 60, "#e4c5ae", pebble) +
    blob(1330, 1290, 2, 20, "#d4583d", pebble) + blob(220, 1330, 1.7, 190, "#84a59d", pebble) + blob(820, 250, 1.1, 180, "#d4583d", half) +
    blob(1060, 1440, 1.2, 0, "#20373b", half) + blob(330, 1010, 1.5, -26, "#2f5d62", frond) + blob(1180, 900, 1.5, 24, "#e8a33d", frond) +
    blob(760, 1160, 1.5, 6, "#d4583d", frond) + blob(680, 640, 0.9, 200, "#20373b", frond) +
    [[560, 420], [1010, 610], [470, 1240], [1500, 760], [90, 700]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="26" fill="#20373b"/>`).join(""), 0.14);
}
function aurora() {
  const W = 1600, H = 2000;
  return svg(W, H, `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="120"/></filter>`,
    `<rect width="${W}" height="${H}" fill="#171033"/><g filter="url(#soft)"><ellipse cx="360" cy="380" rx="520" ry="380" fill="#7a3cf0"/><ellipse cx="1330" cy="620" rx="470" ry="520" fill="#f0517f"/><ellipse cx="520" cy="1240" rx="560" ry="400" fill="#2a6df0"/><ellipse cx="1260" cy="1560" rx="520" ry="380" fill="#ff9f5a"/><ellipse cx="820" cy="900" rx="280" ry="260" fill="#ffd0c2"/></g>`, 0.34);
}
function figure(id, colors) {
  const [wall, light, skin, hair, coat, trim] = colors, W = 1200, H = 1400;
  return svg(W, H, fade("w", [[0, light], [1, wall]], 0.5) + fade("c", [[0, coat], [1, trim]], 0.5),
    `<rect width="${W}" height="${H}" fill="url(#w)"/><circle cx="600" cy="560" r="440" fill="${light}" opacity=".5"/>` + (id === 1
      ? `<path d="M390 560C350 300 480 200 620 205C790 210 870 340 830 560C880 720 850 860 800 900L400 900C340 850 340 700 390 560Z" fill="${hair}"/>`
      : `<path d="M420 520C400 300 500 240 610 240C740 240 800 320 790 520Z" fill="${hair}"/>`) +
    `<path d="M520 760L690 760L700 960L510 960Z" fill="${skin}"/><path d="M510 800C560 850 640 850 692 795L696 850C640 900 560 900 512 850Z" fill="#00000018"/><path d="M452 520C452 420 520 360 606 360C700 360 764 420 764 520C764 690 700 810 608 810C516 810 452 690 452 520Z" fill="${skin}"/>` + (id === 1
      ? `<path d="M440 560C450 400 560 400 640 350C700 410 780 420 780 570C810 420 760 290 610 290C460 290 410 420 440 560Z" fill="${hair}"/>`
      : `<path d="M440 500C450 380 540 400 660 340C740 350 790 420 776 510C760 440 720 430 690 430C600 450 480 430 440 500Z" fill="${hair}"/><path d="M462 600C470 760 540 830 608 830C680 830 748 760 756 600C730 690 690 690 608 690C530 690 490 690 462 600Z" fill="${hair}" opacity=".92"/>`) +
    `<path d="M130 1400C140 1080 330 960 505 925C560 1010 650 1010 702 925C880 960 1060 1080 1070 1400Z" fill="url(#c)"/><path d="M505 925C560 1010 650 1010 702 925L740 940C690 1060 520 1060 470 936Z" fill="${trim}"/>`, 0.14);
}

export const artwork = {
  "dunes": dunes(), "mountains": mountains(), "coast": coast(), "citrus": citrus(), "skyline": skyline(),
  "still-life": stillLife(), "ribbons": ribbons(), "cutouts": cutouts(), "aurora": aurora(),
  "portrait-amber": figure(1, ["#d98a4e", "#f2c48f", "#8a5237", "#2b1a17", "#23403f", "#17302f"]),
  "portrait-sage": figure(2, ["#6f8f7d", "#b9cdb9", "#e0a987", "#4a2c20", "#f0e7d8", "#d8cbb5"]),
  // The photos of CV examples that are not in the library.
  "portrait-olive": figure(1, ["#7f9270", "#d3dcc6", "#6b4130", "#1d1512", "#2f4a36", "#22362a"]),
  "portrait-slate": figure(2, ["#5f7594", "#c9d3e1", "#f0c6a6", "#b88a4e", "#28456b", "#1c3352"]),
};
