import path from "node:path";
import { writeFile } from "node:fs/promises";
import type { Job } from "@prisma/client";
import { db } from "./db";
import { ensureProjectDirs } from "./paths";
import { getSettings } from "./settings";
import { estimateMp3Duration, fitImage, probeDuration } from "./media";
import { textToSpeech } from "./jobs/elevenlabs";
import { generateImage } from "./jobs/fal";
import { renderProject } from "./render";
import { publishFinal } from "./telegram-video";

export type JobType = "tts" | "image" | "render" | "telegram";
export const JOB_TYPES: JobType[] = ["tts", "image", "render", "telegram"];

/** Не более 2 одновременных запросов к каждому API; рендер и отправка в Telegram — по одному. */
const LIMITS: Record<JobType, number> = { tts: 2, image: 2, render: 1, telegram: 1 };
/** Автоматических попыток до статуса «ошибка». */
export const MAX_ATTEMPTS = 3;
/** Пауза после озвучки сцены, сек. */
const SCENE_TAIL_SECONDS = 0.3;

type QueueState = {
  started: boolean;
  ticking: boolean;
  running: Record<JobType, number>;
  timer?: ReturnType<typeof setInterval>;
};

const g = globalThis as unknown as { __eraiQueue?: QueueState };
const state: QueueState = (g.__eraiQueue ??= { started: false, ticking: false, running: { tts: 0, image: 0, render: 0, telegram: 0 } });
state.running.render ??= 0;
state.running.telegram ??= 0;

/** Запускает фоновый обработчик очереди (один на процесс). */
export async function ensureWorker() {
  if (state.started) {
    void tick();
    return;
  }
  state.started = true;
  // Прерванную отправку не повторяем сами: видео могло уже уйти в канал.
  await db.job.updateMany({
    where: { status: "running", type: "telegram" },
    data: { status: "error", progress: 0, error: "Отправка прервана перезапуском. Проверьте канал, прежде чем повторять" },
  });
  // Остальные задачи, прерванные перезапуском сервера, возвращаем в ожидание.
  await db.job.updateMany({ where: { status: "running" }, data: { status: "pending", progress: 0 } });
  state.timer = setInterval(() => void tick(), 2000);
  void tick();
}

async function tick() {
  if (state.ticking) return;
  state.ticking = true;
  try {
    for (const type of JOB_TYPES) {
      while (state.running[type] < LIMITS[type]) {
        const job = await claimNext(type);
        if (!job) break;
        state.running[type]++;
        void runJob(job).finally(() => {
          state.running[type]--;
          void tick();
        });
      }
    }
  } catch (e) {
    console.error("[queue] tick failed", e);
  } finally {
    state.ticking = false;
  }
}

async function claimNext(type: JobType) {
  const now = new Date();
  const next = await db.job.findFirst({
    where: { type, status: "pending", OR: [{ runAfter: null }, { runAfter: { lte: now } }] },
    orderBy: { createdAt: "asc" },
  });
  if (!next) return null;
  const claimed = await db.job.updateMany({
    where: { id: next.id, status: "pending" },
    data: { status: "running", progress: 5, attempts: { increment: 1 }, error: null },
  });
  return claimed.count === 1 ? { ...next, attempts: next.attempts + 1 } : null;
}

async function setProgress(id: string, progress: number) {
  await db.job.update({ where: { id }, data: { progress } }).catch(() => {});
}

async function runJob(job: Job) {
  try {
    if (job.type === "tts") await runTts(job);
    else if (job.type === "image") await runImage(job);
    else if (job.type === "render") await runRender(job);
    else if (job.type === "telegram") await runTelegram(job);
    else throw new Error(`Неизвестный тип задачи: ${job.type}`);
    await db.job.update({ where: { id: job.id }, data: { status: "done", progress: 100, error: null } });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const retry =
      job.type !== "render" &&
      job.type !== "telegram" && // повтор мог бы опубликовать видео дважды
      job.attempts < MAX_ATTEMPTS &&
      !/не задан|Сцена удалена|не выбран|нет текста|нет промпта/.test(message);
    await db.job
      .update({
        where: { id: job.id },
        data: retry
          ? { status: "pending", progress: 0, error: message, runAfter: new Date(Date.now() + 5000 * job.attempts) }
          : { status: "error", progress: 0, error: message },
      })
      .catch(() => {});
  }
}

async function loadScene(job: Job) {
  if (!job.sceneId) throw new Error("Сцена удалена");
  const scene = await db.scene.findUnique({ where: { id: job.sceneId }, include: { project: true } });
  if (!scene) throw new Error("Сцена удалена");
  return scene;
}

async function runTts(job: Job) {
  const scene = await loadScene(job);
  const text = scene.text.trim();
  if (!text) throw new Error("У сцены нет текста");
  const settings = await getSettings();
  if (!settings.elevenVoiceId) throw new Error("Голос ElevenLabs не выбран — откройте «Настройки»");
  await setProgress(job.id, 15);

  const audio = await textToSpeech(text, settings.elevenVoiceId, settings.elevenModel);
  await setProgress(job.id, 70);

  const dir = await ensureProjectDirs(scene.projectId);
  const rel = `audio/${scene.id}.mp3`;
  const file = path.join(dir, rel);
  await writeFile(file, Buffer.from(audio));
  await setProgress(job.id, 85);

  const duration = (await probeDuration(file)) ?? (await estimateMp3Duration(file));
  const seconds = Math.ceil((duration + SCENE_TAIL_SECONDS) * 10) / 10;
  await db.$transaction([
    db.scene.update({ where: { id: scene.id }, data: { audioPath: rel, audioSeconds: duration, seconds } }),
    db.project.update({ where: { id: scene.projectId }, data: { elevenChars: { increment: text.length } } }),
  ]);
}

async function runImage(job: Job) {
  const scene = await loadScene(job);
  const { project } = scene;
  let prompt = scene.visualPrompt.trim();
  if (!prompt) throw new Error("У сцены нет промпта картинки");
  const vs = project.visualStyle.trim();
  if (vs && !prompt.toLowerCase().includes(vs.toLowerCase())) prompt = `${prompt}, ${vs}`;
  const [width, height] = project.format === "shorts" ? [1080, 1920] : [1920, 1080];
  const settings = await getSettings();
  await setProgress(job.id, 15);

  const image = await generateImage(settings.falModel, prompt, width, height);
  await setProgress(job.id, 75);

  const dir = await ensureProjectDirs(scene.projectId);
  const rel = `images/${scene.id}.jpg`;
  const file = path.join(dir, rel);
  await writeFile(file, Buffer.from(image));
  await fitImage(file, width, height);
  await db.$transaction([
    db.scene.update({ where: { id: scene.id }, data: { imagePath: rel } }),
    db.project.update({ where: { id: scene.projectId }, data: { imagesCount: { increment: 1 } } }),
  ]);
}

async function runRender(job: Job) {
  const project = await db.project.findUnique({ where: { id: job.projectId } });
  if (!project) throw new Error("Проект удалён");
  const scenes = await db.scene.findMany({ where: { projectId: project.id }, orderBy: { order: "asc" } });
  const settings = await getSettings();
  let last = 0;
  const result = await renderProject(project, scenes, settings, async (f) => {
    const pct = Math.round(5 + f * 94);
    if (pct > last) {
      last = pct;
      await setProgress(job.id, pct);
    }
  });
  await db.project.update({ where: { id: project.id }, data: { finalAt: new Date(), finalSeconds: result.seconds } });
}

async function runTelegram(job: Job) {
  const project = await db.project.findUnique({ where: { id: job.projectId } });
  if (!project) throw new Error("Проект удалён");
  const settings = await getSettings();
  let last = 0;
  const url = await publishFinal(project, settings.telegramChat, job.payload ?? "", async (pct) => {
    if (pct > last) {
      last = pct;
      await setProgress(job.id, pct);
    }
  });
  await db.project.update({ where: { id: project.id }, data: { telegramAt: new Date(), telegramUrl: url } });
}

export async function enqueueTelegram(projectId: string, caption: string) {
  const existing = await db.job.findFirst({ where: { projectId, type: "telegram", status: { in: ["pending", "running"] } } });
  if (!existing) await db.job.create({ data: { projectId, type: "telegram", payload: caption } });
  await ensureWorker();
}

export async function enqueueRender(projectId: string) {
  const existing = await db.job.findFirst({ where: { projectId, type: "render", status: { in: ["pending", "running"] } } });
  if (!existing) await db.job.create({ data: { projectId, type: "render" } });
  await ensureWorker();
}

/** Ставит задачи в очередь для сцен проекта. onlyMissing — только сцены без готового файла. */
export async function enqueueForProject(projectId: string, types: ("tts" | "image")[], onlyMissing: boolean) {
  const scenes = await db.scene.findMany({ where: { projectId }, orderBy: { order: "asc" } });
  const active = await db.job.findMany({
    where: { projectId, status: { in: ["pending", "running"] } },
    select: { sceneId: true, type: true },
  });
  const busy = new Set(active.map((j) => `${j.sceneId}:${j.type}`));
  const data: { projectId: string; sceneId: string; type: JobType }[] = [];
  for (const type of types) {
    for (const s of scenes) {
      if (busy.has(`${s.id}:${type}`)) continue;
      if (onlyMissing && (type === "tts" ? s.audioPath : s.imagePath)) continue;
      if (type === "tts" && !s.text.trim()) continue;
      if (type === "image" && !s.visualPrompt.trim()) continue;
      data.push({ projectId, sceneId: s.id, type });
    }
  }
  if (data.length) await db.job.createMany({ data });
  await ensureWorker();
  return data.length;
}

export async function enqueueScene(sceneId: string, type: "tts" | "image") {
  const scene = await db.scene.findUnique({ where: { id: sceneId } });
  if (!scene) return;
  const existing = await db.job.findFirst({ where: { sceneId, type, status: { in: ["pending", "running"] } } });
  if (!existing) await db.job.create({ data: { projectId: scene.projectId, sceneId, type } });
  await ensureWorker();
}

export async function retryJob(id: string) {
  await db.job.updateMany({
    where: { id, status: "error" },
    data: { status: "pending", attempts: 0, progress: 0, error: null, runAfter: null },
  });
  await ensureWorker();
}
