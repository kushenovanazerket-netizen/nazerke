"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { rm } from "node:fs/promises";
import { db } from "@/lib/db";
import { CURRENT_PROJECT_COOKIE } from "@/lib/current-project";
import { ensureProjectDirs, projectDir } from "@/lib/paths";
import { LANGUAGES } from "@/lib/format";

const COOKIE_OPTS = { path: "/", httpOnly: true, sameSite: "lax" as const, maxAge: 60 * 60 * 24 * 365 };

function readProjectFields(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  const format = form.get("format") === "shorts" ? "shorts" : "long";
  const langRaw = String(form.get("language") ?? "EN");
  const language = (LANGUAGES as readonly string[]).includes(langRaw) ? langRaw : "EN";
  const minutes = Number(form.get("minutes"));
  const seconds = Number(form.get("seconds"));
  let targetSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : Math.round(minutes * 60);
  if (!Number.isFinite(targetSeconds) || targetSeconds <= 0) targetSeconds = format === "shorts" ? 45 : 600;
  targetSeconds = Math.min(Math.max(Math.round(targetSeconds), 5), 60 * 60);
  const style = String(form.get("style") ?? "").trim();
  const topic = String(form.get("topic") ?? "").trim();
  const character = String(form.get("character") ?? "").trim();
  const visualStyle = String(form.get("visualStyle") ?? "").trim();
  return { name, format, language, targetSeconds, style, topic, character, visualStyle };
}

export async function createProject(form: FormData) {
  const fields = readProjectFields(form);
  const project = await db.project.create({
    data: { ...fields, name: fields.name || "Новый проект" },
  });
  await ensureProjectDirs(project.id);
  (await cookies()).set(CURRENT_PROJECT_COOKIE, project.id, COOKIE_OPTS);
  revalidatePath("/", "layout");
  redirect("/project");
}

export async function openProject(id: string) {
  const project = await db.project.update({ where: { id }, data: { openedAt: new Date() } });
  await ensureProjectDirs(project.id);
  (await cookies()).set(CURRENT_PROJECT_COOKIE, project.id, COOKIE_OPTS);
  revalidatePath("/", "layout");
  redirect("/project");
}

export async function closeProject() {
  (await cookies()).delete(CURRENT_PROJECT_COOKIE);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function updateProject(id: string, form: FormData) {
  const fields = readProjectFields(form);
  await db.project.update({
    where: { id },
    data: { ...fields, name: fields.name || "Без названия" },
  });
  revalidatePath("/", "layout");
}

export async function deleteProject(id: string) {
  await db.project.delete({ where: { id } });
  await rm(projectDir(id), { recursive: true, force: true });
  const store = await cookies();
  if (store.get(CURRENT_PROJECT_COOKIE)?.value === id) store.delete(CURRENT_PROJECT_COOKIE);
  revalidatePath("/", "layout");
  redirect("/");
}
