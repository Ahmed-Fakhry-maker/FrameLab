// The bundled fonts with Arabic letters. Each comes as two files: one for Arabic, and one for the rest. No browser code.
export const arabicFonts = ["Cairo", "Tajawal", "Amiri"];
/** The letters in a font's Arabic file, as its publisher lists them. */
export const ARABIC_RANGE = "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC";
const inFile = new RegExp(`[${ARABIC_RANGE.split(",").map((part) => part.slice(2).split("-").map((code) => `\\u{${code}}`).join("-")).join("")}]`, "u");
export const inArabicFile = (letter: string) => inFile.test(letter);
const serif = ["Lora", "Playfair Display", "DM Serif Display", "Georgia", "Times New Roman"];
/** The Arabic font closest to another font. */
export const arabicFont = (family: string) => arabicFonts.includes(family) ? family : serif.includes(family) ? "Amiri" : "Cairo";
