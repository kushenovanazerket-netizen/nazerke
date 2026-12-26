import path from "node:path";
import { writeFile } from "node:fs/promises";
import type { Job } from "@prisma/client";
import { db } from "./db";
import { CHARACTERS_DIR, ensureProjectDirs } from "./paths";
import { getSettings } from "./settings";
import { castFor, castKey, sceneImageCost, type Hero } from "./cast";
import { getHeroes } from "./characters";
import { estimateMp3Duration, fitImage, probeDuration } from "./media";
import { textToSpeech } from "./jobs/elevenlabs";
import { generateImage, generateWithHeroes } from "./jobs/fal";
import { NoRetryError, submitVideo, waitForVideo, type VideoRequest } from "./jobs/fal-video";
import { clipSeconds, maxCost, videoModel } from "./video-models";
import { renderProject } from "./render";
import { publishFinal } from "./telegram-video";

export type JobType = "tts" | "image" | "video" | "render" | "telegram";
export const JOB_TYPES: JobType[] = ["tts", "image", "video", "render", "telegram"];

/** Не более 2 одновременных запросов к каждому API; рендер и отправка в Telegram — по одному. */
const LIMITS: Record<JobType, number> = { tts: 2, image: 2, video: 2, render: 1, telegram: 1 };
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
const state: QueueState = (g.__eraiQueue ??= { started: false, ticking: false, running: { tts: 0, image: 0, video: 0, render: 0, telegram: 0 } });
state.running.render ??= 0;
state.running.telegram ??= 0;
state.running.video ??= 0;

/** Картинки и видео идут в один API (fal.ai), поэтому делят общий лимит. */
function hasSlot(type: JobType) {
  const { running } = state;
  if (type === "image" || type === "video") return running.image + running.video < LIMITS[type];
  return running[type] < LIMITS[type];
}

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
  // Оживление, прерванное до получения номера запроса, могло быть уже оплачено.
  await db.job.updateMany({
    where: { status: "running", type: "video", NOT: { payload: { contains: "statusUrl" } } },
    data: { status: "error", progress: 0, error: "Прервано перезапуском. Запустите оживление ещё раз" },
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
      while (hasSlot(type)) {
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
    else if (job.type === "video") await runVideo(job);
    else if (job.type === "render") await runRender(job);
    else if (job.type === "telegram") await runTelegram(job);
    else throw new Error(`Неизвестный тип задачи: ${job.type}`);
    await db.job.update({ where: { id: job.id }, data: { status: "done", progress: 100, error: null } });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const retry =
      !(e instanceof NoRetryError) &&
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

  const cast = castFor(prompt, await getHeroes());
  const image = cast.length
    ? await generateWithHeroes(heroPrompt(prompt, cast), cast.map((h) => path.join(CHARACTERS_DIR, h.image)), project.format === "shorts")
    : await generateImage(settings.falModel, prompt, width, height);
  await setProgress(job.id, 75);

  const dir = await ensureProjectDirs(scene.projectId);
  const rel = `images/${scene.id}.jpg`;
  const file = path.join(dir, rel);
  await writeFile(file, Buffer.from(image));
  await fitImage(file, width, height);
  await db.$transaction([
    db.scene.update({ where: { id: scene.id }, data: { imagePath: rel, imageRefs: castKey(cast), imagePrompt: scene.visualPrompt, videoPath: null } }),
    db.project.update({ where: { id: scene.projectId }, data: { imagesCount: { increment: 1 } } }),
  ]);
}

function heroPrompt(scene: string, cast: Hero[]) {
  return [
    cast.map((h, i) => `Figure ${i + 1} shows ${h.name}.`).join(" "),
    `Draw a new cartoon scene: ${scene}`,
    `Each of these characters must look exactly like their figure: same face, hairstyle, body, clothes and colors. If the scene text describes their looks differently, follow the figure. What the scene does to them (frost, snow, ice, dirt, sweat, pale or red skin) is drawn on top of that look. The figures show a neutral face only as a reference: here give them the strong, exaggerated cartoon emotion the scene calls for, clearly visible in the eyes, eyebrows, mouth and body language, with a new pose and camera angle. Do not copy the plain background of the figures. One single continuous shot: each character appears only once. No collage, no split panels, no duplicate faces. No text or letters in the image.`,
  ].join("\n");
}

/** Перерисовывает сцены, кроме отмеченных «Не менять». agreedUsd — цена, которую подтвердил пользователь. */
export async function enqueueRedraw(projectId: string, sceneIds: string[], agreedUsd: number) {
  const [heroes, settings, scenes, active] = await Promise.all([
    getHeroes(),
    getSettings(),
    db.scene.findMany({ where: { projectId, id: { in: sceneIds }, locked: false }, orderBy: { order: "asc" } }),
    db.job.findMany({ where: { projectId, type: { in: ["image", "video"] }, status: { in: ["pending", "running"] } }, select: { sceneId: true } }),
  ]);
  const busy = new Set(active.map((j) => j.sceneId));
  const todo = scenes.filter((s) => s.visualPrompt.trim() && !busy.has(s.id));
  if (todo.reduce((sum, s) => sum + sceneImageCost(s.visualPrompt, heroes, settings.falModel), 0) > agreedUsd + 0.005) {
    throw new Error("Цена изменилась. Обновите страницу");
  }
  if (todo.length) await db.job.createMany({ data: todo.map((s) => ({ projectId, sceneId: s.id, type: "image" })) });
  await ensureWorker();
  return todo.length;
}

/** Данные задачи «video». request появляется, когда fal.ai принял платный запрос. */
type VideoPayload = { model: string; seconds: number; request?: VideoRequest };

async function runVideo(job: Job) {
  const scene = await loadScene(job);
  const payload = JSON.parse(job.payload ?? "{}") as VideoPayload;
  const model = videoModel(payload.model);
  const dir = await ensureProjectDirs(scene.projectId);

  // После сбоя или перезапуска ждём уже оплаченный запрос, а не создаём новый.
  if (!payload.request) {
    if (!scene.imagePath) throw new NoRetryError("У сцены нет картинки");
    try {
      payload.request = await submitVideo({
        endpoint: model.endpoint,
        resolution: model.resolution,
        image: path.join(dir, scene.imagePath),
        prompt: motionPrompt(scene.visualPrompt, scene.text),
        seconds: payload.seconds,
      });
    } catch (e) {
      throw new NoRetryError(e instanceof Error ? e.message : String(e));
    }
    await db.job.update({ where: { id: job.id }, data: { payload: JSON.stringify(payload) } });
  }

  let video: ArrayBuffer;
  try {
    // Точного прогресса fal.ai не даёт: полоса просто растёт со временем.
    video = await waitForVideo(payload.request, (ms) => setProgress(job.id, Math.min(90, 10 + Math.round(ms / 2000))));
  } catch (e) {
    if (e instanceof NoRetryError) {
      await db.job.update({ where: { id: job.id }, data: { payload: JSON.stringify({ ...payload, request: undefined }) } });
    }
    throw e;
  }
  const rel = `video/${scene.id}.mp4`;
  await writeFile(path.join(dir, rel), Buffer.from(video));
  await db.$transaction([
    db.scene.update({ where: { id: scene.id }, data: { videoPath: rel } }),
    db.project.update({ where: { id: scene.projectId }, data: { videoCost: { increment: payload.seconds * model.usd } } }),
  ]);
}

function motionPrompt(visual: string, narration: string) {
  return [
    "Animate this picture as a scene of a 2D cartoon. The characters act with strong, exaggerated cartoon emotion that fits this moment of the story. Start from the emotion in the picture and let it grow: eyes widen or narrow, eyebrows and mouth move, breathing is visible, and the whole body shows the feeling through posture, hands and gestures (for example trembling, flinching, clutching, leaning in). Their movements are clear and purposeful, never a frozen pose. The surroundings move too: wind, snow, water, fire, smoke or light where they are present. One continuous shot with a gentle camera move.",
    "Keep the drawing style, clothes, colors and each character's identity exactly as in the picture; only expression and pose change. No text, no captions, no new characters, nobody talks to the camera.",
    visual.trim() && `The picture: ${visual.trim()}`,
    narration.trim() && `What happens at this moment of the story: ${narration.trim()}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Ставит в очередь оживление сцен. agreedUsd — цена, которую подтвердил пользователь:
 * если сцены с тех пор изменились и выходит дороже, ничего не запускаем.
 */
export async function enqueueVideos(projectId: string, sceneIds: string[], modelId: string, agreedUsd: number) {
  const model = videoModel(modelId);
  const scenes = await db.scene.findMany({ where: { projectId, id: { in: sceneIds }, imagePath: { not: null } }, orderBy: { order: "asc" } });
  const active = await db.job.findMany({
    where: { projectId, type: { in: ["video", "image"] }, status: { in: ["pending", "running"] } },
    select: { sceneId: true },
  });
  const busy = new Set(active.map((j) => j.sceneId));
  const todo = scenes.filter((s) => !busy.has(s.id));
  if (todo.reduce((sum, s) => sum + maxCost(s.seconds, model.id), 0) > agreedUsd + 0.005) {
    throw new Error("Длина сцен изменилась, и цена стала другой. Обновите страницу");
  }
  if (todo.length) {
    await db.job.createMany({
      data: todo.map((s) => {
        const payload: VideoPayload = { model: model.id, seconds: clipSeconds(s.seconds) };
        return { projectId, sceneId: s.id, type: "video", payload: JSON.stringify(payload) };
      }),
    });
  }
  await ensureWorker();
  return todo.length;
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
      if (type === "image" && (!s.visualPrompt.trim() || (s.locked && s.imagePath))) continue;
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
