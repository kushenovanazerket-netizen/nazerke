import { getCurrentProject } from "@/lib/current-project";
import { db } from "@/lib/db";
import { ensureWorker } from "@/lib/queue";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureWorker();
  const project = await getCurrentProject();
  if (!project) return Response.json({ jobs: [], usage: null });
  const [jobs, scenes] = await Promise.all([
    db.job.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "asc" } }),
    db.scene.findMany({ where: { projectId: project.id }, orderBy: { order: "asc" }, select: { id: true, text: true } }),
  ]);
  const index = new Map(scenes.map((s, i) => [s.id, { n: i + 1, text: s.text }]));
  return Response.json({
    usage: { elevenChars: project.elevenChars, imagesCount: project.imagesCount },
    jobs: jobs.map((j) => ({
      id: j.id,
      type: j.type,
      status: j.status,
      progress: j.progress,
      attempts: j.attempts,
      error: j.error,
      sceneId: j.sceneId,
      // оживление можно повторить бесплатно, только если fal.ai уже принял запрос
      canRetry: j.type !== "video" || Boolean(j.payload?.includes("statusUrl")),
      scene: j.sceneId ? (index.get(j.sceneId) ?? null) : null,
    })),
  });
}
