import type { Theme } from "./dsl.ts";
const theme = (primary: string, secondary: string, accent: string, background: string, text: string, heading: string, body: string): Theme =>
  ({ primary, secondary, accent, background, text, heading, body });
export const forest = theme("#234b37", "#7d9471", "#c77b59", "#f6f3e9", "#2b3a30", "Playfair Display", "DM Sans");
export const clay = theme("#8f3f28", "#e3a27c", "#e8b04b", "#fbf1e6", "#3d251c", "DM Serif Display", "DM Sans");
export const ink = theme("#15171c", "#5d6470", "#ff5a36", "#f4f2ee", "#15171c", "Space Grotesk", "Inter");
export const night = theme("#f5efe4", "#8d93c7", "#ffb45c", "#14183a", "#e4e4f2", "Space Grotesk", "Inter");
export const coral = theme("#c9362b", "#ffb59e", "#1d3f5e", "#fff3ec", "#2b1d1a", "Montserrat", "Montserrat");
export const sky = theme("#17458f", "#9cc6ef", "#f6a13a", "#f1f6fc", "#16233a", "Montserrat", "Inter");
export const plum = theme("#4d1f4a", "#c7a0c4", "#e2755b", "#f8eff2", "#35202f", "Playfair Display", "Lora");
export const lemon = theme("#1f2a24", "#7a8a5c", "#1f6b4c", "#ffd84a", "#1f2a24", "Bebas Neue", "DM Sans");
export const stone = theme("#3b3a36", "#a39c8f", "#9a6b45", "#eeeae2", "#3b3a36", "Lora", "Lora");
export const mono = theme("#111111", "#8a8a8a", "#111111", "#ffffff", "#222222", "Oswald", "Inter");
export const teal = theme("#0c4a4e", "#8fc1b5", "#ee8a4d", "#eff7f3", "#12302f", "DM Serif Display", "DM Sans");
export const blush = theme("#9c4a55", "#e9c1bd", "#b98a4a", "#fdf5f2", "#4d2f33", "Playfair Display", "Lora");
export const neon = theme("#ffffff", "#b9a6ff", "#d7ff4f", "#171033", "#efeaff", "Space Grotesk", "Space Grotesk");
export const berry = theme("#a8184b", "#f7b4c6", "#ffc83d", "#fff4f6", "#3a0f20", "Oswald", "DM Sans");
export const cobalt = theme("#1b34d6", "#aab6ff", "#ff7a59", "#f3f4ff", "#101a5c", "Space Grotesk", "DM Sans");
