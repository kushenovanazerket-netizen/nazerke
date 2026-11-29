import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { projectDir } from "@/lib/paths";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".mp4": "video/mp4",
};

/** Отдаёт файлы проекта (аудио, картинки, видео) только из его папки. */
export async function GET(_req: Request, ctx: RouteContext<"/api/media/[projectId]/[...path]">) {
  const { projectId, path: parts } = await ctx.params;
  if (!/^[a-z0-9]+$/i.test(projectId)) return new Response("Not found", { status: 404 });
  const base = projectDir(projectId);
  const file = path.resolve(base, ...parts);
  if (!file.startsWith(base + path.sep)) return new Response("Not found", { status: 404 });
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response("Not found", { status: 404 });
  try {
    const [buf, st] = await Promise.all([readFile(file), stat(file)]);
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": type, "Content-Length": String(st.size), "Cache-Control": "no-cache" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
