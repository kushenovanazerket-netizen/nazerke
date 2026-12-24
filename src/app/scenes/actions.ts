"use server";

import { revalidatePath } from "next/cache";
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { getHeroes } from "@/lib/characters";
import { getClaude } from "@/lib/claude";
import { getCurrentProject } from "@/lib/current-project";
import { rewriteEmotions } from "@/lib/emotion";
import { isSubtitlePosition } from "@/lib/format";

function clampSeconds(v: unknown) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 5;
  return Math.min(Math.max(Math.round(n * 10) / 10, 0.5), 600);
}

function refresh() {
  revalidatePath("/scenes");
  revalidatePath("/timeline");
  revalidatePath("/project");
}

export async function updateScene(
  id: string,
  fields: { text?: string; visualPrompt?: string; seconds?: number; subtitlePosition?: string; locked?: boolean },
) {
  const data: typeof fields = {};
  if (typeof fields.text === "string") data.text = fields.text;
  if (typeof fields.visualPrompt === "string") data.visualPrompt = fields.visualPrompt;
  if (fields.seconds !== undefined) data.seconds = clampSeconds(fields.seconds);
  if (fields.subtitlePosition !== undefined) {
    data.subtitlePosition = isSubtitlePosition(fields.subtitlePosition) ? fields.subtitlePosition : "";
  }
  if (typeof fields.locked === "boolean") data.locked = fields.locked;
  await db.scene.update({ where: { id }, data });
  refresh();
}

/** Claude добавляет эмоции в промпты всех сцен, кроме «Не менять». Возвращает новые промпты по id сцены. */
export async function addEmotions(): Promise<{ prompts: Record<string, string>; error?: string }> {
  const fail = (error: string) => ({ prompts: {}, error });
  const project = await getCurrentProject();
  if (!project) return fail("Проект не открыт");
  const client = getClaude();
  if (!client) return fail("ANTHROPIC_API_KEY не задан в .env.local");
  const scenes = await db.scene.findMany({ where: { projectId: project.id }, orderBy: { order: "asc" } });

  let prompts: Map<string, string>;
  try {
    prompts = await rewriteEmotions(
      client,
      project,
      scenes.map((s) => ({ ...s, rewrite: !s.locked && s.visualPrompt.trim() !== "" })),
      await getHeroes(),
    );
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return fail("Неверный ANTHROPIC_API_KEY");
    if (e instanceof Anthropic.RateLimitError) return fail("Превышен лимит запросов Anthropic, попробуйте через минуту");
    return fail(e instanceof Error ? e.message : "Неизвестная ошибка");
  }

  const saved: Record<string, string> = {};
  for (const s of scenes) {
    const visualPrompt = prompts.get(s.id);
    if (!visualPrompt || visualPrompt === s.visualPrompt) continue;
    // Пока Claude думал, сцену могли изменить, удалить или отметить «Не менять»: такую не трогаем.
    const same = { id: s.id, visualPrompt: s.visualPrompt, locked: false };
    const [, updated] = await db.$transaction([
      // Старая картинка должна помнить свой промпт, иначе её не предложат перерисовать.
      db.scene.updateMany({ where: { ...same, imagePath: { not: null }, imagePrompt: null }, data: { imagePrompt: s.visualPrompt } }),
      db.scene.updateMany({ where: same, data: { visualPrompt } }),
    ]);
    if (updated.count) saved[s.id] = visualPrompt;
  }
  refresh();
  return { prompts: saved };
}

/** Добавляет пустую сцену после сцены с индексом afterIndex (или в конец). */
export async function addScene(projectId: string, afterIndex?: number) {
  const scenes = await db.scene.findMany({ where: { projectId }, orderBy: { order: "asc" }, select: { id: true } });
  const at = afterIndex === undefined ? scenes.length : Math.min(afterIndex + 1, scenes.length);
  const created = await db.scene.create({ data: { projectId, order: at, text: "", visualPrompt: "", seconds: 5 } });
  const ids = scenes.map((s) => s.id);
  ids.splice(at, 0, created.id);
  await db.$transaction(ids.map((sid, i) => db.scene.update({ where: { id: sid }, data: { order: i } })));
  refresh();
  return created.id;
}

export async function deleteScene(id: string) {
  const scene = await db.scene.delete({ where: { id } });
  const rest = await db.scene.findMany({ where: { projectId: scene.projectId }, orderBy: { order: "asc" }, select: { id: true } });
  await db.$transaction(rest.map((s, i) => db.scene.update({ where: { id: s.id }, data: { order: i } })));
  refresh();
}

export async function reorderScenes(projectId: string, ids: string[]) {
  const existing = await db.scene.findMany({ where: { projectId }, select: { id: true } });
  const known = new Set(existing.map((s) => s.id));
  if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
    throw new Error("Список сцен устарел, обновите страницу");
  }
  await db.$transaction(ids.map((id, i) => db.scene.update({ where: { id }, data: { order: i } })));
  refresh();
}
