import { getCurrentProject } from "@/lib/current-project";
import { getHeroes } from "@/lib/characters";
import { sceneImageCost } from "@/lib/cast";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { QueuePanel } from "@/components/queue/QueuePanel";
import { db } from "@/lib/db";
import { listMusic } from "@/lib/render";
import { projectDir } from "@/lib/paths";
import { checkFfmpeg } from "@/lib/system";
import { parseDesign } from "@/lib/design";
import { CAPTION_LIMIT } from "@/lib/format";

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
  const [heroes, prompts] = await Promise.all([
    getHeroes(),
    db.scene.findMany({ where: { projectId: project.id, visualPrompt: { not: "" } }, select: { visualPrompt: true, imagePath: true } }),
  ]);
  const imageCost = (list: typeof prompts) => list.reduce((sum, s) => sum + sceneImageCost(s.visualPrompt, heroes, settings.falModel), 0);
  const [missingAudio, missingImages, ffmpeg] = await Promise.all([
    db.scene.count({ where: { projectId: project.id, audioPath: null } }),
    db.scene.count({ where: { projectId: project.id, imagePath: null } }),
    checkFfmpeg(),
  ]);
  if (project._count.scenes === 0) blockers.push("В проекте нет сцен — сначала создайте сценарий");

  const design = parseDesign(project.designJson)[0];
  const caption = (design ? `${design.title}\n\n${design.description}` : project.name).slice(0, CAPTION_LIMIT);

  return (
    <>
      <PageHeader
        title="Очередь и рендер"
        subtitle={`${project.name} · картинки ${project.format === "shorts" ? "1080×1920" : "1920×1080"}`}
      />
      <div className="p-8">
        <QueuePanel
          blockers={blockers}
          imageCost={{ missing: imageCost(prompts.filter((s) => !s.imagePath)), all: imageCost(prompts) }}
          sceneCount={project._count.scenes}
          render={{
            projectId: project.id,
            folder: projectDir(project.id),
            finalAt: project.finalAt?.toISOString() ?? null,
            finalSeconds: project.finalSeconds,
            missingAudio,
            missingImages,
            music: await listMusic(),
            settings: {
              renderMusic: settings.renderMusic,
              musicVolume: settings.musicVolume,
              subtitles: settings.subtitles,
              subtitlePosition: settings.subtitlePosition,
            },
            shorts: project.format === "shorts",
            ffmpeg: ffmpeg.installed,
          }}
          telegram={{
            ready: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && settings.telegramChat),
            chat: settings.telegramChat,
            caption,
            hasFinal: Boolean(project.finalAt),
            sentAt: project.telegramAt?.toISOString() ?? null,
            sentUrl: project.telegramUrl,
          }}
        />
      </div>
    </>
  );
}
