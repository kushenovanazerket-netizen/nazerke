import path from "node:path";
import { existsSync } from "node:fs";
import { rm, stat } from "node:fs/promises";
import type { Project } from "@prisma/client";
import { runFfmpeg } from "./ffmpeg";
import { probeDuration } from "./media";
import { projectDir } from "./paths";
import { sendVideo } from "./telegram";

/** Боты могут отправлять файлы до 50 МБ; оставляем запас. */
const MAX_BYTES = 49_000_000;
const TARGET_BYTES = 45_000_000;
const AUDIO_KBPS = 96;

/** Битрейт видео, при котором копия длиной seconds укладывается в TARGET_BYTES. */
export function fitBitrate(seconds: number) {
  const kbps = Math.floor((TARGET_BYTES * 8) / 1000 / seconds) - AUDIO_KBPS;
  return Math.min(4000, kbps);
}

/** Отправляет final.mp4 в канал. Файл больше 50 МБ сначала сжимается в отдельную копию, оригинал не меняется. */
export async function publishFinal(
  project: Project,
  chat: string,
  caption: string,
  onProgress: (pct: number) => Promise<void> | void,
) {
  if (!chat) throw new Error("Telegram-канал не указан, откройте «Настройки»");
  const dir = projectDir(project.id);
  const final = path.join(dir, "final.mp4");
  if (!project.finalAt || !existsSync(final)) throw new Error("Сначала соберите видео (final.mp4)");

  const seconds = (await probeDuration(final)) ?? project.finalSeconds ?? 0;
  const shorts = project.format === "shorts";
  let [w, h] = shorts ? [1080, 1920] : [1920, 1080];
  let file = final;
  const copy = path.join(dir, "telegram_tmp.mp4");
  try {
    if ((await stat(final)).size > MAX_BYTES) {
      const kbps = seconds > 0 ? fitBitrate(seconds) : 0;
      if (kbps < 100) throw new Error("Видео слишком длинное для Telegram: бот может отправить не больше 50 МБ");
      const short = kbps >= 300 ? 720 : 480;
      const long = short === 720 ? 1280 : 854;
      [w, h] = shorts ? [short, long] : [long, short];
      await runFfmpeg(
        [
          "-i", final,
          "-vf", `scale=${w}:${h}`,
          "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
          "-b:v", `${kbps}k`, "-maxrate", `${Math.round(kbps * 1.5)}k`, "-bufsize", `${kbps * 3}k`,
          "-c:a", "aac", "-b:a", `${AUDIO_KBPS}k`, "-movflags", "+faststart",
          copy,
        ],
        { duration: seconds, onProgress: (f) => void onProgress(Math.round(5 + f * 75)) },
      );
      if ((await stat(copy)).size > MAX_BYTES) throw new Error("Не удалось сжать видео до 50 МБ");
      file = copy;
    }
    await onProgress(85);
    return await sendVideo(chat, file, { caption, width: w, height: h, seconds });
  } finally {
    await rm(copy, { force: true });
  }
}
