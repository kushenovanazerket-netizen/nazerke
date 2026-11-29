import { cookies } from "next/headers";
import { db } from "./db";

export const CURRENT_PROJECT_COOKIE = "erai_project";

/** Открытый сейчас проект (хранится в cookie), или null. */
export async function getCurrentProject() {
  const store = await cookies();
  const id = store.get(CURRENT_PROJECT_COOKIE)?.value;
  if (!id) return null;
  return db.project.findUnique({
    where: { id },
    include: { _count: { select: { scenes: true, jobs: true } } },
  });
}
