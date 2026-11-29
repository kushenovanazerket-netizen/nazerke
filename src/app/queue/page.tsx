import { getCurrentProject } from "@/lib/current-project";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { QueuePanel } from "@/components/queue/QueuePanel";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const project = await getCurrentProject();
  if (!project) {
    return (
      <>
        <PageHeader title="Очередь" />
        <NoProject />
      </>
    );
  }
  const settings = await getSettings();
  const blockers: string[] = [];
  if (!process.env.ELEVENLABS_API_KEY?.trim()) blockers.push("ELEVENLABS_API_KEY не задан в .env.local — озвучка не запустится");
  else if (!settings.elevenVoiceId) blockers.push("Голос ElevenLabs не выбран — выберите его в «Настройках»");
  if (!process.env.FAL_KEY?.trim()) blockers.push("FAL_KEY не задан в .env.local — картинки не запустятся");
  if (project._count.scenes === 0) blockers.push("В проекте нет сцен — сначала создайте сценарий");

  return (
    <>
      <PageHeader
        title="Очередь"
        subtitle={`${project.name} · картинки ${project.format === "shorts" ? "1080×1920" : "1920×1080"}`}
      />
      <div className="p-8">
        <QueuePanel blockers={blockers} sceneCount={project._count.scenes} />
      </div>
    </>
  );
}
