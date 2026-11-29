import path from "node:path";
import { mkdir } from "node:fs/promises";

export const ROOT_DIR = process.cwd();
export const PROJECTS_DIR = path.join(ROOT_DIR, "projects");
export const MUSIC_DIR = path.join(ROOT_DIR, "music");

export function projectDir(id: string) {
  return path.join(PROJECTS_DIR, id);
}

/** Создаёт /projects/<id>/{audio,images} */
export async function ensureProjectDirs(id: string) {
  const dir = projectDir(id);
  await mkdir(path.join(dir, "audio"), { recursive: true });
  await mkdir(path.join(dir, "images"), { recursive: true });
  return dir;
}
