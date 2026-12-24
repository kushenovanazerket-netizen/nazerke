"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/current-project";
import { spawn } from "node:child_process";
import { enqueueForProject, enqueueRedraw, enqueueRender, enqueueScene, enqueueTelegram, enqueueVideos, ensureWorker, retryJob } from "@/lib/queue";
import { projectDir } from "@/lib/paths";
import { setSettings } from "@/lib/settings";
import { CAPTION_LIMIT, isSubtitlePosition } from "@/lib/format";
import { videoModel } from "@/lib/video-models";

type MediaJob = "tts" | "image";

async function projectId() {
  const p = await getCurrentProject();
  if (!p) throw new Error("Проект не открыт");
  return p.id;
}

export async function enqueueAll(types: MediaJob[], onlyMissing: boolean) {
  const n = await enqueueForProject(await projectId(), types, onlyMissing);
  revalidatePath("/queue");
  return n;
}

export async function enqueueOne(sceneId: string, type: MediaJob) {
  await enqueueScene(sceneId, type);
  revalidatePath("/scenes");
}

/** Платное действие: вызывается только после подтверждения цены agreedUsd. */
export async function animateScenes(sceneIds: string[], modelId: string, agreedUsd: number): Promise<{ count: number; error?: string }> {
  try {
    await setSettings({ videoModel: videoModel(modelId).id });
    return { count: await enqueueVideos(await projectId(), sceneIds, modelId, agreedUsd) };
  } catch (e) {
    return { count: 0, error: e instanceof Error ? e.message : "Не удалось запустить" };
  }
}

/** Платное действие: вызывается только после подтверждения цены agreedUsd. */
export async function redrawScenes(sceneIds: string[], agreedUsd: number): Promise<{ count: number; error?: string }> {
  try {
    return { count: await enqueueRedraw(await projectId(), sceneIds, agreedUsd) };
  } catch (e) {
    return { count: 0, error: e instanceof Error ? e.message : "Не удалось запустить" };
  }
}

export async function retry(jobId: string) {
  await retryJob(jobId);
}

export async function retryAllErrors() {
  const id = await projectId();
  // Отправку в Telegram и оживление повторяют только вручную: первое публикует, второе стоит денег.
  await db.job.updateMany({
    where: { projectId: id, status: "error", type: { notIn: ["telegram", "video"] } },
    data: { status: "pending", attempts: 0, progress: 0, error: null, runAfter: null },
  });
  await ensureWorker();
}

export async function clearFinished() {
  await db.job.deleteMany({ where: { projectId: await projectId(), status: "done" } });
}

export async function cancelPending() {
  await db.job.deleteMany({ where: { projectId: await projectId(), status: { in: ["pending", "error"] } } });
}

export async function startRender() {
  await enqueueRender(await projectId());
}

export async function sendToTelegram(caption: string) {
  await enqueueTelegram(await projectId(), caption.trim().slice(0, CAPTION_LIMIT));
}

export async function saveRenderSettings(values: { renderMusic: string; musicVolume: string; subtitles: string; subtitlePosition: string }) {
  const vol = Math.min(1, Math.max(0, Number(values.musicVolume) || 0));
  await setSettings({
    renderMusic: values.renderMusic || "auto",
    musicVolume: String(vol),
    subtitles: ["auto", "on", "off"].includes(values.subtitles) ? values.subtitles : "auto",
    subtitlePosition: isSubtitlePosition(values.subtitlePosition) ? values.subtitlePosition : "low",
  });
}

/** Открывает папку проекта в файловом менеджере (Проводник / Finder). */
export async function openProjectFolder() {
  const dir = projectDir(await projectId());
  const [cmd, args] =
    process.platform === "win32"
      ? ["explorer", [dir]]
      : process.platform === "darwin"
        ? ["open", [dir]]
        : ["xdg-open", [dir]];
  try {
    const child = spawn(/*turbopackIgnore: true*/ cmd, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
    return { ok: true, dir };
  } catch {
    return { ok: false, dir };
  }
}
