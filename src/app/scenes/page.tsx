import { getCurrentProject } from "@/lib/current-project";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { ScenesEditor } from "@/components/scenes/ScenesEditor";

export const dynamic = "force-dynamic";

export default async function ScenesPage() {
  const project = await getCurrentProject();
  if (!project) {
    return (
      <>
        <PageHeader title="Сцены" />
        <NoProject />
      </>
    );
  }
  const scenes = await db.scene.findMany({
    where: { projectId: project.id },
    orderBy: { order: "asc" },
    select: { id: true, text: true, visualPrompt: true, seconds: true },
  });
  return (
    <>
      <PageHeader title="Сцены" subtitle={`${project.name} · изменения сохраняются автоматически`} />
      <div className="mx-auto max-w-4xl p-8">
        <ScenesEditor
          key={scenes.map((s) => s.id).join()}
          projectId={project.id}
          initial={scenes}
          targetSeconds={project.targetSeconds}
        />
      </div>
    </>
  );
}
