"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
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
  fields: { text?: string; visualPrompt?: string; seconds?: number; subtitlePosition?: string },
) {
  const data: { text?: string; visualPrompt?: string; seconds?: number; subtitlePosition?: string } = {};
  if (typeof fields.text === "string") data.text = fields.text;
  if (typeof fields.visualPrompt === "string") data.visualPrompt = fields.visualPrompt;
  if (fields.seconds !== undefined) data.seconds = clampSeconds(fields.seconds);
  if (fields.subtitlePosition !== undefined) {
    data.subtitlePosition = isSubtitlePosition(fields.subtitlePosition) ? fields.subtitlePosition : "";
  }
  await db.scene.update({ where: { id }, data });
  refresh();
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
