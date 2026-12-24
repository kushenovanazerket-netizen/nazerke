import { getCurrentProject } from "@/lib/current-project";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { getHeroes } from "@/lib/characters";
import { getSettings } from "@/lib/settings";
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
    select: {
      id: true,
      text: true,
      visualPrompt: true,
      seconds: true,
      audioPath: true,
      audioSeconds: true,
      imagePath: true,
      imageRefs: true,
      imagePrompt: true,
      locked: true,
      subtitlePosition: true,
      videoPath: true,
      updatedAt: true,
    },
  });
  const settings = await getSettings();
  return (
    <>
      <PageHeader title="Сцены" subtitle={`${project.name} · изменения сохраняются автоматически`} />
      <div className="mx-auto max-w-4xl p-8">
        <ScenesEditor
          key={scenes.map((s) => `${s.id}:${s.seconds}:${s.audioPath}:${s.imagePath}`).join()}
          projectId={project.id}
          initial={scenes.map(({ updatedAt, ...s }) => ({ ...s, version: updatedAt.getTime() }))}
          heroes={await getHeroes()}
          falModel={settings.falModel}
          subtitleDefault={project.format === "shorts" && settings.subtitles !== "off" ? settings.subtitlePosition : null}
          videoModel={settings.videoModel}
          hasFalKey={Boolean(process.env.FAL_KEY?.trim())}
          targetSeconds={project.targetSeconds}
        />
      </div>
    </>
  );
}
