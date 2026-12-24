import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export type FfmpegStatus = { installed: true; version: string } | { installed: false };

export async function checkFfmpeg(): Promise<FfmpegStatus> {
  try {
    const { stdout } = await run("ffmpeg", ["-version"], { timeout: 5000 });
    const first = stdout.split("\n")[0] ?? "";
    const match = first.match(/ffmpeg version (\S+)/);
    return { installed: true, version: match?.[1] ?? first };
  } catch {
    return { installed: false };
  }
}

export const API_KEYS = ["ANTHROPIC_API_KEY", "ELEVENLABS_API_KEY", "FAL_KEY", "TELEGRAM_BOT_TOKEN", "YOUTUBE_API_KEY"] as const;

/** Только факт наличия ключа — сами ключи никогда не уходят в браузер. */
export function apiKeyStatus() {
  return API_KEYS.map((name) => ({ name, set: Boolean(process.env[name]?.trim()) }));
}
