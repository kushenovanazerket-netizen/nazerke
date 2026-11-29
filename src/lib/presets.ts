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

/** Персонажи канала по умолчанию: школьники Ер (9 лет) и Ай (8 лет), брат и сестра (описание на английском для промптов). */
export const DEFAULT_CHARACTERS =
  "Er: a 9-year-old schoolboy, the older brother, short black hair, round face, orange puffer jacket, small brown school backpack. " +
  "Ai: his 8-year-old sister, a schoolgirl with two black pigtails, round face, teal parka, white knit hat. " +
  "Both drawn as cute kids in the same simple 2D cartoon style, always wearing these clothes.";
