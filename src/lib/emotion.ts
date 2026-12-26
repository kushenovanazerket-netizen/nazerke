import type Anthropic from "@anthropic-ai/sdk";
import { castFor, type Hero } from "./cast";
import { CLAUDE_MODEL, CONDITION_RULE, EMOTION_RULE, FRAMING_RULE } from "./claude";

// Переписывает промпты картинок готового проекта: добавляет героям эмоции и показывает опасность в каждой сцене, не меняя историю.

const EMOTION_SYSTEM = `You direct the acting in a cartoon made of AI-generated pictures. You get the finished narration and the current picture prompt of every scene. Rewrite the picture prompts so that the characters show strong emotion and the danger they are in stays visible in every scene. The narration is final and is not part of your answer.

Reply with a single JSON object that matches the provided schema, with one entry for each scene marked rewrite="yes" and no others. "number" is the scene's number.

Rules for every rewritten visual_prompt:
- Keep what happens, the place, the time of day, the weather, the objects and the characters of the current prompt. Do not add or remove characters. Do not change the story.
- Keep every character's name exactly as written, and keep the description of their looks.
- ${CONDITION_RULE} Take the condition from the narration, and add it even where the current prompt leaves it out.
- ${EMOTION_RULE}
- ${FRAMING_RULE}
- Read the whole narration first, so that the emotion fits this moment and changes from scene to scene.
- If a scene shows no people or animals, change its prompt only to show the main condition.
- Write in English. No text or letters in the image. If a visual style is given, end the prompt with it, word for word.`;

const EMOTION_JSON_SCHEMA = {
  type: "object",
  properties: {
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: { number: { type: "integer" }, visual_prompt: { type: "string" } },
        required: ["number", "visual_prompt"],
        additionalProperties: false,
      },
    },
  },
  required: ["scenes"],
  additionalProperties: false,
};

type EmotionScene = { id: string; text: string; visualPrompt: string; rewrite: boolean };

/** Возвращает новые промпты по id сцены. Сцены, где Claude потерял или добавил героя, остаются как были. */
export async function rewriteEmotions(
  client: Anthropic,
  project: { character: string; visualStyle: string; format: string },
  scenes: EmotionScene[],
  heroes: Hero[],
) {
  const content = [
    `Format: ${project.format === "shorts" ? "YouTube Shorts, vertical" : "long YouTube video, widescreen"}`,
    `Recurring characters: ${project.character || "none"}`,
    `Visual style: ${project.visualStyle || "not specified"}`,
    "",
    ...scenes.map(
      (s, i) =>
        `<scene number="${i + 1}" rewrite="${s.rewrite ? "yes" : "no"}">\n<narration>${s.text}</narration>\n<visual_prompt>${s.visualPrompt}</visual_prompt>\n</scene>`,
    ),
  ].join("\n");

  const res = await client.beta.messages
    .stream({
      model: CLAUDE_MODEL,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: EMOTION_JSON_SCHEMA } },
      system: EMOTION_SYSTEM,
      messages: [{ role: "user", content }],
    })
    .finalMessage();
  if (res.stop_reason === "refusal") throw new Error("Claude отказался отвечать. Проверьте тексты сцен.");
  if (res.stop_reason !== "end_turn") throw new Error("Ответ Claude оборвался, попробуйте ещё раз");

  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const answer = JSON.parse(text) as { scenes: { number: number; visual_prompt: string }[] };
  const names = (prompt: string) => castFor(prompt, heroes).map((h) => h.name).join();
  const prompts = new Map<string, string>();
  for (const { number, visual_prompt } of answer.scenes) {
    const scene = scenes[number - 1];
    const prompt = visual_prompt.trim();
    if (!scene?.rewrite || !prompt || names(prompt) !== names(scene.visualPrompt)) continue;
    prompts.set(scene.id, prompt);
  }
  return prompts;
}
