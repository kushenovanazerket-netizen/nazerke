import { Plus, Clock, Clapperboard, Smartphone, Monitor } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/current-project";
import { createProject, openProject } from "./actions";
import { PageHeader } from "@/components/PageHeader";
import { ProjectFields } from "@/components/ProjectFields";
import { formatDuration } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [projects, current] = await Promise.all([
    db.project.findMany({
      orderBy: { openedAt: "desc" },
      include: { _count: { select: { scenes: true } } },
    }),
    getCurrentProject(),
  ]);

  return (
    <>
      <PageHeader title="Главная" subtitle="Создайте новый проект или откройте один из существующих" />
      <div className="grid gap-6 p-8 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-ink-300">
            Проекты <span className="text-ink-500">· {projects.length}</span>
          </h2>
          {projects.length === 0 ? (
            <div className="panel p-10 text-center text-sm text-ink-300">
              Пока нет ни одного проекта. Создайте первый справа.
            </div>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {projects.map((p) => {
                const isCurrent = current?.id === p.id;
                const Icon = p.format === "shorts" ? Smartphone : Monitor;
                return (
                  <li key={p.id} className={`panel flex flex-col p-4 ${isCurrent ? "ring-1 ring-accent/60" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">{p.name}</div>
                        <div className="mt-0.5 truncate text-xs text-ink-300">{p.topic || "Тема не задана"}</div>
                      </div>
                      {isCurrent && (
                        <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] text-accent">открыт</span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-300">
                      <span className="flex items-center gap-1.5"><Icon size={13} />{p.format === "shorts" ? "Shorts" : "Длинное"}</span>
                      <span>{p.language}</span>
                      <span className="flex items-center gap-1.5"><Clock size={13} />{formatDuration(p.targetSeconds)}</span>
                      <span className="flex items-center gap-1.5"><Clapperboard size={13} />{p._count.scenes} сцен</span>
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-[11px] text-ink-500">
                        Изменён {p.updatedAt.toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}
                      </span>
                      <form action={openProject.bind(null, p.id)}>
                        <button className={isCurrent ? "btn-ghost py-1.5" : "btn-primary py-1.5"}>Открыть</button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel h-fit p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-white">
            <Plus size={18} className="text-accent" /> Новый проект
          </h2>
          <form action={createProject} className="grid gap-5">
            <ProjectFields isNew />
            <button className="btn-primary w-full">Создать проект</button>
          </form>
        </section>
      </div>
    </>
  );
}
