"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/current-project";
import { enqueueForProject, enqueueScene, ensureWorker, retryJob, type JobType } from "@/lib/queue";

async function projectId() {
  const p = await getCurrentProject();
  if (!p) throw new Error("Проект не открыт");
  return p.id;
}

export async function enqueueAll(types: JobType[], onlyMissing: boolean) {
  const n = await enqueueForProject(await projectId(), types, onlyMissing);
  revalidatePath("/queue");
  return n;
}

export async function enqueueOne(sceneId: string, type: JobType) {
  await enqueueScene(sceneId, type);
  revalidatePath("/scenes");
}

export async function retry(jobId: string) {
  await retryJob(jobId);
}

export async function retryAllErrors() {
  const id = await projectId();
  await db.job.updateMany({
    where: { projectId: id, status: "error" },
    data: { status: "pending", attempts: 0, progress: 0, error: null, runAfter: null },
  });
  await ensureWorker();
}

export async function clearFinished() {
  await db.job.deleteMany({ where: { projectId: await projectId(), status: "done" } });
}

export async function cancelPending() {
  await db.job.deleteMany({ where: { projectId: await projectId(), status: { in: ["pending", "error"] } } });
}
