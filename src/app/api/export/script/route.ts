import { getCurrentProject } from "@/lib/current-project";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/format";
import { parseDesign } from "@/lib/design";

export const dynamic = "force-dynamic";

/** Скачивание сценария текущего проекта в .txt. ?prompts=0 — без промптов картинок. */
export async function GET(req: Request) {
  const project = await getCurrentProject();
  if (!project) return new Response("Проект не открыт", { status: 404 });
  const withPrompts = new URL(req.url).searchParams.get("prompts") !== "0";
  const scenes = await db.scene.findMany({ where: { projectId: project.id }, orderBy: { order: "asc" } });
  const total = scenes.reduce((s, x) => s + x.seconds, 0);
  const design = parseDesign(project.designJson)[0];

  const lines: string[] = [
    design?.title || project.name,
    "=".repeat(Math.min(60, (design?.title || project.name).length)),
    `Хронометраж: ${formatDuration(total)} · сцен: ${scenes.length} · язык: ${project.language}`,
    "",
  ];
  let t = 0;
  scenes.forEach((s, i) => {
    lines.push(`[${formatDuration(t)}] Сцена ${i + 1}${i === 0 ? " (хук)" : ""} · ${s.seconds} сек`);
    lines.push(s.text);
    if (withPrompts && s.visualPrompt) lines.push(`  Картинка: ${s.visualPrompt}`);
    lines.push("");
    t += s.seconds;
  });
  lines.push("— Только текст диктора —", "", scenes.map((s) => s.text).join("\n\n"), "");

  const safe = project.name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().replace(/\s+/g, "_") || "script";
  return new Response(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="script.txt"; filename*=UTF-8''${encodeURIComponent(safe)}.txt`,
    },
  });
}
