// Оформление видео: 3 варианта названия, описания, тегов и превью.

export type DesignVariant = {
  title: string;
  description: string;
  tags: string[];
  thumbnail_text: string;
  thumbnail_prompt: string;
};

export const DESIGN_JSON_SCHEMA = {
  type: "object",
  properties: {
    variants: {
      type: "array",
      description: "Ровно 3 разных варианта оформления",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
          thumbnail_text: { type: "string" },
          thumbnail_prompt: { type: "string" },
        },
        required: ["title", "description", "tags", "thumbnail_text", "thumbnail_prompt"],
        additionalProperties: false,
      },
    },
  },
  required: ["variants"],
  additionalProperties: false,
} as const;

export function parseDesign(raw: string | null | undefined): DesignVariant[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.variants)) return [];
    return data.variants.map((v: Record<string, unknown>) => ({
      title: String(v.title ?? ""),
      description: String(v.description ?? ""),
      tags: Array.isArray(v.tags) ? v.tags.map(String) : [],
      thumbnail_text: String(v.thumbnail_text ?? ""),
      thumbnail_prompt: String(v.thumbnail_prompt ?? ""),
    }));
  } catch {
    return [];
  }
}

export const DESIGN_SYSTEM = `You package YouTube videos for a US audience: titles, descriptions, tags and thumbnails that earn clicks without lying about the content.

Return exactly 3 distinct variants, each with a different angle (for example: the extreme number, the mystery, the emotional stakes).

- title: under 70 characters, curiosity-driven, concrete (numbers, stakes, time limits). No clickbait the video doesn't pay off. No all-caps titles.
- description: 3 short paragraphs. The first two lines hook the viewer and contain the main keywords. Then a short summary without spoiling the ending. Then 3–5 relevant hashtags on the last line.
- tags: 12–20 search tags, from broad to specific, lowercase, no "#".
- thumbnail_text: 1–3 words of huge text for the thumbnail, ideally a striking number or extreme (for example "-60°C", "7 DAYS", "$0 LEFT").
- thumbnail_prompt: an English prompt for an image model: the channel's characters (described with the exact wording given) with an exaggerated emotion, one clear focal object, simple background with strong contrast, bold saturated colors, 16:9 composition with empty space for the big text on one side. Do not put any text or letters in the image itself.

Write title, description and thumbnail_text in the requested language.`;
