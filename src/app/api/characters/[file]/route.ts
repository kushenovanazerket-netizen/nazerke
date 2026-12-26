import path from "node:path";
import { readFile } from "node:fs/promises";
import { CHARACTERS_DIR } from "@/lib/paths";

export const dynamic = "force-dynamic";

/** Отдаёт образцы героев. Имя файла меняется с каждой картинкой, поэтому его можно кешировать. */
export async function GET(_req: Request, ctx: RouteContext<"/api/characters/[file]">) {
  const { file } = await ctx.params;
  if (!/^[a-z0-9]+-\d+\.jpg$/i.test(file)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(CHARACTERS_DIR, file));
    return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
