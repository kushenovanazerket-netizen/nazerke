import Anthropic from "@anthropic-ai/sdk";
import { HOOK_MAX_SECONDS, SCRIPT_JSON_SCHEMA } from "./script";

export const CLAUDE_MODEL = "claude-sonnet-5-5";

export type WriterMode = "script" | "analysis";

export type WriterParams = {
  input: string;
  language: string;
  seconds: number;
  style: string;
  format: string;
  character?: string;
  visualStyle?: string;
};

const LANGUAGE_NAMES: Record<string, string> = {
  RU: "Russian",
  KZ: "Kazakh (Cyrillic script)",
  EN: "English",
};

export function getClaude() {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return null;
  return new Anthropic();
}

/** Правила картинок с героями: общие для новых сценариев и для кнопки «Добавить эмоции». */
export const EMOTION_RULE = `Emotion: this is a cartoon, so characters act big. For every character in a visual_prompt, describe one strong, clearly readable emotion that fits this exact moment, through the face (eyes, eyebrows, mouth) and through body language (posture, hands, what they are doing). For example: "eyes wide with terror, eyebrows raised, mouth open in a shout, shoulders hunched, both hands gripping the door". Never leave a character neutral, posing or smiling without a reason in the story: in danger they look scared, desperate, exhausted or determined. Let the emotion change from scene to scene with the story, and let two characters in one scene react differently.`;

export const FRAMING_RULE = `Framing: when characters are in the scene, start the visual_prompt with "One single continuous shot, medium close-up" (or "medium shot" if the action needs the whole body) and show faces large enough to read the emotion, turned toward the viewer or in three-quarter view. Say that each character is shown only once, and add "No collage, no split panels, no duplicate faces". Do not give instructions about empty areas or about which part of the frame the faces are in: the image model answers them with a collage. Clothes and poses must make sense for the place and the weather.`;

const SCRIPT_SYSTEM = `You are a senior scriptwriter for faceless YouTube channels (voice-over narration over AI-generated images). You write scripts that hold viewer retention.

Reply with a single JSON object that matches the provided schema: title, hook, scenes[{text, visual_prompt, seconds}]. No other text.

Rules for every script:
- Hook: scene 1 is the hook. It must be at most ${HOOK_MAX_SECONDS} seconds of narration. The "hook" field repeats the text of scene 1 word for word.
- Open loop: in the first scenes, raise a question, mystery or promise that is paid off only near the end, so the viewer keeps watching.
- One idea per scene. Short, spoken sentences that sound natural read aloud.
- Timing: "seconds" is how long the narrator takes to read the scene's text. Assume about 2.3 words per second for Russian and Kazakh and about 2.6 for English, and make the text length match. The sum of all "seconds" must be within 5% of the requested duration.
- Shorts (vertical): fast pace, 3–8 second scenes. Long videos: 6–15 second scenes, with a small re-hook or twist every 60–90 seconds.
- "text" and "title" are written in the requested language. "visual_prompt" is always in English: one concrete still image for an image model (subject, setting, composition, lighting, style), no text or letters in the image, a consistent visual style across scenes, and vertical framing for Shorts or widescreen for long videos.
- Recurring characters: if they are given, the story is about them and the narration calls them by name. Put them in most scenes. In visual_prompt, describe each character who appears with the same wording as given (name plus appearance) every time, so the image model draws the same people.
- ${EMOTION_RULE}
- ${FRAMING_RULE}
- Visual style: if one is given, end every visual_prompt with it, word for word.
- If the user gives a reference script, use only its structure and techniques as inspiration; never copy its wording.
- If the user asks to change an earlier script in this chat, return the complete revised script.`;

const ANALYSIS_SYSTEM = `You are a YouTube retention analyst. The user gives you someone else's video script (or its transcript). Break down how it is built so the user can reuse the techniques in their own faceless videos.

Structure your answer in Markdown with these sections:
1. Hook: the exact opening lines, how long they take to say, and why they work or don't.
2. Open loops: which questions or promises are set up, and where each one is paid off.
3. Retention: the techniques that keep people watching (pattern interrupts, re-hooks, stakes, curiosity gaps, pacing), with quotes.
4. Twists and turning points: where the story turns, in order, with rough timestamps if you can estimate them.
5. Structure: a short outline of the script as a list of beats.
6. What to borrow: 3–5 concrete techniques to reuse, and what to avoid.

Be concrete and quote the script. Write in the requested language.`;

export function systemPrompt(mode: WriterMode) {
  return mode === "analysis" ? ANALYSIS_SYSTEM : SCRIPT_SYSTEM;
}

/** Собирает текст запроса пользователя вместе с параметрами. */
export function buildUserMessage(mode: WriterMode, p: WriterParams) {
  const lang = LANGUAGE_NAMES[p.language] ?? p.language;
  if (mode === "analysis") {
    return `Analyze this reference script. Answer in ${lang}.\n\n<reference>\n${p.input}\n</reference>`;
  }
  const format = p.format === "shorts" ? "YouTube Shorts, vertical 1080×1920" : "long YouTube video, 1920×1080";
  return [
    `Language: ${lang}`,
    `Target duration: ${p.seconds} seconds`,
    `Format: ${format}`,
    `Style: ${p.style || "not specified"}`,
    `Recurring characters: ${p.character || "none"}`,
    `Visual style for images: ${p.visualStyle || "not specified"}`,
    "",
    "Request (a topic, a reference, or a change to the previous script):",
    p.input,
  ].join("\n");
}

export function scriptOutputConfig() {
  return {
    effort: "medium" as const,
    format: { type: "json_schema" as const, schema: SCRIPT_JSON_SCHEMA as unknown as Record<string, unknown> },
  };
}
