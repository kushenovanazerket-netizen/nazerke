import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rename, stat } from "node:fs/promises";

const run = promisify(execFile);

/** Длительность аудио в секундах через ffprobe; null если ffprobe недоступен. */
export async function probeDuration(file: string): Promise<number | null> {
  try {
    const { stdout } = await run(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file],
      { timeout: 15000 },
    );
    const d = parseFloat(stdout.trim());
    return Number.isFinite(d) && d > 0 ? d : null;
  } catch {
    return null;
  }
}

/** Оценка длительности mp3 128 kbps по размеру файла (если нет ffprobe). */
export async function estimateMp3Duration(file: string) {
  const { size } = await stat(file);
  return size / (128_000 / 8);
}

/** Приводит картинку к точному размеру через ffmpeg: обрезает по центру или, с pad, дополняет светлыми полями. */
export async function fitImage(file: string, width: number, height: number, pad = false) {
  const tmp = file.replace(/(\.\w+)$/, ".fit$1");
  try {
    await run(
      "ffmpeg",
      [
        "-y",
        "-loglevel", "error",
        "-i", file,
        "-vf",
        pad
          ? `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:-1:-1:color=0xE6E6E6`
          : `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
        "-frames:v", "1",
        "-q:v", "2",
        tmp,
      ],
      { timeout: 30000 },
    );
    await rename(tmp, file);
    return true;
  } catch {
    return false;
  }
}
