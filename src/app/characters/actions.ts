"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { drawCandidate, removePicture, saveCandidate } from "@/lib/characters";

export type HeroResult = { error?: string };

async function attempt(fn: () => Promise<unknown>): Promise<HeroResult> {
  try {
    await fn();
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Не удалось выполнить" };
  } finally {
    revalidatePath("/characters");
    revalidatePath("/scenes");
  }
}

export async function addCharacter() {
  return attempt(() => db.character.create({ data: { name: "Name", description: "" } }));
}

export async function updateCharacter(id: string, fields: { name: string; description: string }) {
  const name = fields.name.trim();
  if (!name) return { error: "Впишите имя" };
  return attempt(() => db.character.update({ where: { id }, data: { name, description: fields.description.trim() } }));
}

/** Платное действие: одна картинка на fal.ai. */
export async function drawCharacter(id: string) {
  return attempt(() => drawCandidate(id));
}

export async function uploadCharacter(id: string, form: FormData) {
  return attempt(async () => {
    const file = form.get("image");
    if (!(file instanceof File) || !file.size) throw new Error("Выберите картинку");
    await saveCandidate(id, new Uint8Array(await file.arrayBuffer()));
  });
}

export async function approveCharacter(id: string) {
  return attempt(async () => {
    const c = await db.character.findUniqueOrThrow({ where: { id } });
    if (!c.candidate) return;
    await db.character.update({ where: { id }, data: { image: c.candidate, candidate: null } });
    if (c.image) await removePicture(c.image);
  });
}

export async function deleteCharacter(id: string) {
  return attempt(async () => {
    const c = await db.character.delete({ where: { id } });
    for (const name of [c.image, c.candidate]) if (name) await removePicture(name);
  });
}
