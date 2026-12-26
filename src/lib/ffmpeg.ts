import { spawn } from "node:child_process";

/** Запускает ffmpeg; onProgress получает долю 0..1 по out_time относительно duration. */
export function runFfmpeg(
  args: string[],
  opts: { cwd?: string; duration?: number; onProgress?: (fraction: number) => void } = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-progress", "pipe:1", "-nostats", ...args], {
      cwd: opts.cwd,
      windowsHide: true,
    });
    let stderr = "";
    let buf = "";
    proc.stdout.on("data", (d: Buffer) => {
      buf += d.toString();
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const m = line.match(/^out_time_us=(\d+)/);
        if (m && opts.duration && opts.onProgress) {
          opts.onProgress(Math.min(1, Number(m[1]) / 1e6 / opts.duration));
        }
      }
    });
    proc.stderr.on("data", (d: Buffer) => {
      stderr = (stderr + d.toString()).slice(-4000);
    });
    proc.on("error", (e) =>
      reject(new Error((e as NodeJS.ErrnoException).code === "ENOENT" ? "ffmpeg не найден — установите его (см. «Настройки»)" : e.message)),
    );
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg завершился с кодом ${code}: ${stderr.trim().split("\n").slice(-3).join(" ")}`));
    });
  });
}
