import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { getCurrentProject } from "@/lib/current-project";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { formatDuration } from "@/lib/format";
import { HOOK_MAX_SECONDS } from "@/lib/script";

export const dynamic = "force-dynamic";

const COLORS = ["bg-sky-600/70", "bg-indigo-600/70", "bg-cyan-700/70", "bg-blue-700/70", "bg-violet-700/60"];

function tickStep(span: number) {
  const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300];
  return steps.find((s) => span / s <= 14) ?? 600;
}

export default async function TimelinePage() {
  const project = await getCurrentProject();
  if (!project) {
    return (
      <>
        <PageHeader title="Таймлайн" />
        <NoProject />
      </>
    );
  }
  const scenes = await db.scene.findMany({ where: { projectId: project.id }, orderBy: { order: "asc" } });
  const total = scenes.reduce((s, x) => s + x.seconds, 0);
  const target = project.targetSeconds;
  const span = Math.max(total, target, 1);
  const step = tickStep(span);
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step);
  const hook = scenes[0];
  const hookTooLong = hook ? hook.seconds > HOOK_MAX_SECONDS : false;
  const diff = target > 0 ? (total - target) / target : 0;

  const rows = scenes.map((s, i) => ({
    ...s,
    index: i,
    start: scenes.slice(0, i).reduce((sum, x) => sum + x.seconds, 0),
  }));

  return (
    <>
      <PageHeader title="Таймлайн" subtitle={project.name} />
      <div className="grid gap-6 p-8">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="panel p-4">
            <div className="text-[11px] uppercase tracking-wider text-ink-300">Общий хронометраж</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{formatDuration(total)}</div>
            <div className={`mt-0.5 text-xs ${Math.abs(diff) > 0.1 ? "text-amber-300" : "text-ink-300"}`}>
              цель {formatDuration(target)}
              {scenes.length > 0 && ` · ${diff >= 0 ? "+" : "−"}${formatDuration(Math.abs(total - target))}`}
            </div>
          </div>
          <div className="panel p-4">
            <div className="text-[11px] uppercase tracking-wider text-ink-300">Сцен</div>
            <div className="mt-1 text-2xl font-semibold text-white">{scenes.length}</div>
            <div className="mt-0.5 text-xs text-ink-300">
              в среднем {scenes.length ? (total / scenes.length).toFixed(1) : 0} сек
            </div>
          </div>
          <div className={`panel p-4 ${hookTooLong ? "border-amber-500/50 bg-amber-500/10" : ""}`}>
            <div className="text-[11px] uppercase tracking-wider text-ink-300">Хук</div>
            {hook ? (
              <div className={`mt-1 flex items-center gap-2 text-sm ${hookTooLong ? "text-amber-200" : "text-emerald-300"}`}>
                {hookTooLong ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
                {hookTooLong
                  ? `${hook.seconds} сек: длиннее ${HOOK_MAX_SECONDS} сек, сократите`
                  : `${hook.seconds} сек, в норме`}
              </div>
            ) : (
              <div className="mt-1 text-sm text-ink-300">нет сцен</div>
            )}
          </div>
        </div>

        {scenes.length === 0 ? (
          <div className="panel p-10 text-center text-sm text-ink-300">
            Сцен пока нет. Добавьте их в разделе <Link href="/scenes" className="text-accent hover:underline">«Сцены»</Link>.
          </div>
        ) : (
          <>
            <div className="panel overflow-x-auto p-4">
              <div className="min-w-[720px]">
                <div className="relative mb-1 h-5 text-[10px] tabular-nums text-ink-300">
                  {ticks.map((t) => (
                    <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / span) * 100}%` }}>
                      {formatDuration(t)}
                    </span>
                  ))}
                </div>
                <div className="relative">
                  <div className="flex h-20 overflow-hidden rounded-lg bg-ink-900">
                    {rows.map((s) => {
                      const isHook = s.index === 0;
                      const color = isHook
                        ? hookTooLong
                          ? "bg-amber-500/80"
                          : "bg-accent"
                        : COLORS[s.index % COLORS.length];
                      return (
                        <Link
                          key={s.id}
                          href={`/scenes#scene-${s.id}`}
                          title={`${s.index + 1}. ${s.text.slice(0, 120)} (${s.seconds} сек)`}
                          className={`group relative flex min-w-0 flex-col justify-between border-r border-ink-950/60 px-1.5 py-1 text-white hover:brightness-125 ${color}`}
                          style={{ width: `${(s.seconds / span) * 100}%` }}
                        >
                          <span className="truncate text-[11px] font-semibold">{isHook ? "ХУК" : s.index + 1}</span>
                          <span className="truncate text-[10px] opacity-80">{s.seconds}с</span>
                        </Link>
                      );
                    })}
                  </div>
                  {target !== total && (
                    <div
                      className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-white/80"
                      style={{ left: `${(target / span) * 100}%` }}
                      title={`Цель ${formatDuration(target)}`}
                    />
                  )}
                  <div
                    className="pointer-events-none absolute -bottom-1 h-1 rounded bg-red-400/70"
                    style={{ left: 0, width: `${(Math.min(HOOK_MAX_SECONDS, span) / span) * 100}%` }}
                    title={`Граница хука ${HOOK_MAX_SECONDS} сек`}
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-ink-300">
                  <span className="flex items-center gap-1.5"><span className="h-1 w-4 rounded bg-red-400/70" /> первые {HOOK_MAX_SECONDS} сек (лимит хука)</span>
                  {target !== total && (
                    <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-white/80" /> цель {formatDuration(target)}</span>
                  )}
                  <span>Нажмите на сцену, чтобы её отредактировать</span>
                </div>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-ink-900 text-left text-[11px] uppercase tracking-wider text-ink-300">
                  <tr>
                    <th className="w-12 px-4 py-2">#</th>
                    <th className="w-20 px-2 py-2">Начало</th>
                    <th className="w-16 px-2 py-2">Сек</th>
                    <th className="px-2 py-2">Текст</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-700">
                  {rows.map((s) => (
                    <tr key={s.id} className="hover:bg-ink-800">
                      <td className="px-4 py-2 text-ink-300">{s.index + 1}</td>
                      <td className="px-2 py-2 tabular-nums text-ink-200">{formatDuration(s.start)}</td>
                      <td className={`px-2 py-2 tabular-nums ${s.index === 0 && hookTooLong ? "text-amber-300" : "text-ink-200"}`}>{s.seconds}</td>
                      <td className="max-w-0 truncate px-2 py-2 text-ink-100">
                        <Link href={`/scenes#scene-${s.id}`} className="hover:text-accent">{s.text || <span className="text-ink-300">без текста</span>}</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
