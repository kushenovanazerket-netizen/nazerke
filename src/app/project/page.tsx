import { getCurrentProject } from "@/lib/current-project";
import { projectDir } from "@/lib/paths";
import { formatDuration, FORMAT_LABELS } from "@/lib/format";
import { closeProject, deleteProject, updateProject } from "../actions";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { ProjectFields } from "@/components/ProjectFields";
import { SaveButton } from "@/components/SaveButton";
import { DeleteProjectButton } from "@/components/DeleteProjectButton";

export const dynamic = "force-dynamic";

export default async function ProjectPage() {
  const project = await getCurrentProject();
  if (!project) {
    return (
      <>
        <PageHeader title="Проект" />
        <NoProject />
      </>
    );
  }

  const stats = [
    { k: "Формат", v: FORMAT_LABELS[project.format] ?? project.format },
    { k: "Цель по длительности", v: formatDuration(project.targetSeconds) },
    { k: "Сцен", v: project._count.scenes },
    { k: "Задач в очереди", v: project._count.jobs },
  ];

  return (
    <>
      <PageHeader
        title={project.name}
        subtitle={`Создан ${project.createdAt.toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" })}`}
        actions={
          <form action={closeProject}>
            <button className="btn-ghost">Закрыть проект</button>
          </form>
        }
      />
      <div className="grid gap-6 p-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <form action={updateProject.bind(null, project.id)} className="panel grid gap-5 p-5" key={project.updatedAt.getTime()}>
          <h2 className="font-semibold text-white">Параметры проекта</h2>
          <ProjectFields defaults={project} />
          <div>
            <SaveButton />
          </div>
        </form>

        <aside className="grid h-fit gap-4">
          <div className="panel grid grid-cols-2 gap-px overflow-hidden bg-ink-700 p-0">
            {stats.map((s) => (
              <div key={s.k} className="bg-ink-850 p-4">
                <div className="text-[11px] uppercase tracking-wider text-ink-300">{s.k}</div>
                <div className="mt-1 text-lg font-semibold text-white">{s.v}</div>
              </div>
            ))}
          </div>
          <div className="panel p-4">
            <div className="label">Папка проекта</div>
            <code className="block break-all rounded-md bg-ink-900 px-2 py-1.5 text-xs text-ink-200">
              {projectDir(project.id)}
            </code>
            <p className="mt-2 text-xs text-ink-300">Здесь будут audio/, images/ и final.mp4.</p>
          </div>
          <div className="panel p-4">
            <DeleteProjectButton action={deleteProject.bind(null, project.id)} />
          </div>
        </aside>
      </div>
    </>
  );
}
