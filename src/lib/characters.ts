import path from "node:path";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { db } from "./db";
import { fitImage } from "./media";
import { CHARACTERS_DIR } from "./paths";
import { DEFAULT_HEROES } from "./presets";
import { getSettings, setSettings } from "./settings";
import { generateImage } from "./jobs/fal";
import type { Hero } from "./cast";

/** Сторона квадратного образца. */
export const PORTRAIT_SIZE = 1024;

/** Герои с утверждённым образом. */
export async function getHeroes(): Promise<Hero[]> {
  const rows = await db.character.findMany({ where: { image: { not: null } }, orderBy: { createdAt: "asc" } });
  return rows.map((c) => ({ name: c.name, image: c.image! }));
}

/** При первом открытии раздела добавляет Er и Ai. */
export async function listCharacters() {
  const settings = await getSettings();
  if (!settings.heroesSeeded) {
    await setSettings({ heroesSeeded: "1" });
    if ((await db.character.count()) === 0) {
      for (const h of DEFAULT_HEROES) await db.character.create({ data: h });
    }
  }
  return db.character.findMany({ orderBy: { createdAt: "asc" } });
}

/** Сохраняет картинку как вариант внешности; образцом она станет после утверждения. */
export async function saveCandidate(id: string, data: Uint8Array) {
  const character = await db.character.findUniqueOrThrow({ where: { id } });
  await mkdir(CHARACTERS_DIR, { recursive: true });
  const name = `${id}-${Date.now()}.jpg`;
  const file = path.join(CHARACTERS_DIR, name);
  await writeFile(file, data);
  if (!(await fitImage(file, PORTRAIT_SIZE, PORTRAIT_SIZE, true))) {
    await rm(file, { force: true });
    throw new Error("Не удалось прочитать картинку. Нужен файл JPG, PNG или WebP и установленный ffmpeg");
  }
  await db.character.update({ where: { id }, data: { candidate: name } });
  if (character.candidate) await removePicture(character.candidate);
}

export async function drawCandidate(id: string) {
  const c = await db.character.findUniqueOrThrow({ where: { id } });
  const { falModel } = await getSettings();
  const prompt =
    `Character design reference of one person, full body from head to feet, standing, facing the viewer, neutral friendly expression, arms relaxed. ${c.description}. ` +
    "Plain light gray background, even neutral lighting, simple 2D cartoon illustration, minimal character design, clean outlines. Only one figure, no text, no props, no extra views.";
  await saveCandidate(id, new Uint8Array(await generateImage(falModel, prompt, PORTRAIT_SIZE, PORTRAIT_SIZE)));
}

export async function removePicture(name: string) {
  await rm(path.join(CHARACTERS_DIR, path.basename(name)), { force: true });
}
