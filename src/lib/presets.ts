// Стили-заготовки для англоязычного (US) канала. Это описания жанра и рисовки,
// персонаж канала задаётся отдельно и должен быть своим.
export const STYLE_PRESETS = [
  {
    id: "money",
    label: "Money story",
    style:
      "Money story: documentary storytelling about companies, billionaires and markets. High stakes, concrete dollar amounts, a villain or a fatal mistake, cliffhangers before each section.",
    visualStyle:
      "simple flat 2D cartoon illustration, thick clean outlines, subtle paper texture, warm cinematic lighting, expressive exaggerated faces, rich dark backgrounds",
  },
  {
    id: "survival",
    label: "Survival story",
    style:
      "Survival story: the characters try to survive extreme conditions for N hours or days. Countdown structure, rising danger, resource management, a twist in every act, an uncertain ending.",
    visualStyle:
      "simple 2D cartoon illustration, minimal character design, moody cinematic lighting, strong contrast between cold blue environment and warm orange light sources",
  },
] as const;

export const DEFAULT_PRESET = STYLE_PRESETS[1];

/** Персонажи канала по умолчанию: взрослые брат и сестра Ер и Ай (описание на английском для промптов). */
export const DEFAULT_CHARACTERS =
  "Er: an adult man in his mid-twenties, the older brother, short black hair, thick eyebrows, orange puffer jacket, brown backpack. " +
  "Ai: his adult younger sister in her early twenties, long black braid, round face, teal parka, white knit hat. " +
  "Both drawn in the same simple 2D cartoon style, always wearing these clothes.";

/** Те же герои по отдельности — для раздела «Персонажи». */
export const DEFAULT_HEROES = [
  {
    name: "Er",
    description: "An adult man in his mid-twenties, short black hair, thick eyebrows, orange puffer jacket, brown backpack, dark trousers, boots",
  },
  {
    name: "Ai",
    description: "An adult woman in her early twenties, long black braid, round face, teal parka, white knit hat, dark trousers, boots",
  },
];
