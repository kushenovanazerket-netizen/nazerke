"use server";

import Anthropic from "@anthropic-ai/sdk";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/current-project";
import { CLAUDE_MODEL, getClaude } from "@/lib/claude";
import { DESIGN_JSON_SCHEMA, DESIGN_SYSTEM, parseDesign } from "@/lib/design";

const LANG: Record<string, string> = { EN: "English", RU: "Russian", KZ: "Kazakh (Cyrillic script)" };

export async function generateDesign(): Promise<{ ok: boolean; error?: string }> {
  const project = await getCurrentProject();
  if (!project) return { ok: false, error: "Проект не открыт" };
  const client = getClaude();
  if (!client) return { ok: false, error: "ANTHROPIC_API_KEY не задан в .env.local" };
  const scenes = await db.scene.findMany({ where: { projectId: project.id }, orderBy: { order: "asc" } });
  if (!scenes.length) return { ok: false, error: "В проекте нет сцен — сначала создайте сценарий" };

  const script = scenes.map((s, i) => `${i + 1}. ${s.text}`).join("\n");
  const prompt = [
    `Language: ${LANG[project.language] ?? project.language}`,
    `Format: ${project.format === "shorts" ? "YouTube Shorts" : "long YouTube video"}, about ${Math.round(project.targetSeconds / 60)} min`,
    `Working title: ${project.name}`,
    `Style: ${project.style || "not specified"}`,
    `Channel characters: ${project.character || "none"}`,
    `Visual style: ${project.visualStyle || "not specified"}`,
    "",
    "<script>",
    script,
    "</script>",
  ].join("\n");

  try {
    const res = await client.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: DESIGN_JSON_SCHEMA as unknown as Record<string, unknown> },
      },
      system: DESIGN_SYSTEM,
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "Claude отказался отвечать. Проверьте сценарий." };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    if (!parseDesign(text).length) return { ok: false, error: "Claude вернул неожиданный ответ, попробуйте ещё раз" };
    await db.project.update({ where: { id: project.id }, data: { designJson: text } });
    revalidatePath("/design");
    return { ok: true };
  } catch (e) {
    const message =
      e instanceof Anthropic.AuthenticationError
        ? "Неверный ANTHROPIC_API_KEY"
        : e instanceof Anthropic.RateLimitError
          ? "Превышен лимит запросов Anthropic, попробуйте через минуту"
          : e instanceof Error
            ? e.message
            : "Неизвестная ошибка";
    return { ok: false, error: message };
  }
}
