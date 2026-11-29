"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, Check, ImageIcon, Loader2, RotateCcw, Sparkles, Trash2, X, Clock } from "lucide-react";
import { cancelPending, clearFinished, enqueueAll, retry, retryAllErrors } from "@/app/queue/actions";

type JobView = {
  id: string;
  type: "tts" | "image";
  status: "pending" | "running" | "done" | "error";
  progress: number;
  attempts: number;
  error: string | null;
  scene: { n: number; text: string } | null;
};

const STATUS = {
  pending: { label: "ожидание", cls: "bg-ink-700 text-ink-200", Icon: Clock },
  running: { label: "в работе", cls: "bg-accent/20 text-accent", Icon: Loader2 },
  done: { label: "готово", cls: "bg-emerald-500/15 text-emerald-300", Icon: Check },
  error: { label: "ошибка", cls: "bg-red-500/15 text-red-300", Icon: X },
} as const;

export function QueuePanel({ blockers, sceneCount }: { blockers: string[]; sceneCount: number }) {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobView[]>([]);
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = useCallback(async () => {
    const res = await fetch("/api/queue", { cache: "no-store" });
    if (res.ok) setJobs((await res.json()).jobs);
  }, []);

  const active = jobs.some((j) => j.status === "pending" || j.status === "running");
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, active ? 1500 : 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load, active]);

  // Когда очередь опустела, обновляем серверные данные (расход в меню).
  useEffect(() => {
    if (!active) router.refresh();
  }, [active, router]);

  function act(fn: () => Promise<unknown>, after?: (r: unknown) => void) {
    start(async () => {
      const r = await fn();
      after?.(r);
      await load();
    });
  }

  const count = (s: JobView["status"]) => jobs.filter((j) => j.status === s).length;
  const total = jobs.length;
  const overall = total ? Math.round(jobs.reduce((s, j) => s + (j.status === "done" ? 100 : j.progress), 0) / total) : 0;
  const enqueue = (types: ("tts" | "image")[]) =>
    act(
      () => enqueueAll(types, onlyMissing),
      (n) => setNote(n ? `Добавлено задач: ${n}` : "Новых задач нет: всё уже готово или в очереди"),
    );

  return (
    <div className="grid gap-5">
      {blockers.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {blockers.map((b) => (
            <div key={b}>• {b}</div>
          ))}
        </div>
      )}

      <div className="panel flex flex-wrap items-center gap-2 p-4">
        <button className="btn-primary" disabled={pending || sceneCount === 0} onClick={() => enqueue(["tts", "image"])}>
          <Sparkles size={15} /> Озвучка и картинки
        </button>
        <button className="btn-ghost" disabled={pending || sceneCount === 0} onClick={() => enqueue(["tts"])}>
          <AudioLines size={15} /> Только озвучка
        </button>
        <button className="btn-ghost" disabled={pending || sceneCount === 0} onClick={() => enqueue(["image"])}>
          <ImageIcon size={15} /> Только картинки
        </button>
        <label className="ml-2 flex items-center gap-2 text-sm text-ink-200">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="accent-accent" />
          только для сцен без файлов
        </label>
        {note && <span className="text-sm text-ink-300">{note}</span>}
      </div>

      <div className="panel p-4">
        <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <span className="font-medium text-white">Прогресс {overall}%</span>
          {(["pending", "running", "done", "error"] as const).map((s) => (
            <span key={s} className="text-ink-300">
              {STATUS[s].label}: <b className="text-ink-100">{count(s)}</b>
            </span>
          ))}
          <span className="ml-auto flex gap-2">
            <button className="btn-ghost py-1 text-xs" disabled={pending || count("error") === 0} onClick={() => act(retryAllErrors)}>
              <RotateCcw size={13} /> Повторить ошибки
            </button>
            <button className="btn-ghost py-1 text-xs" disabled={pending || count("done") === 0} onClick={() => act(clearFinished)}>
              <Check size={13} /> Убрать готовые
            </button>
            <button className="btn-ghost py-1 text-xs" disabled={pending || count("pending") + count("error") === 0} onClick={() => act(cancelPending)}>
              <Trash2 size={13} /> Отменить ожидающие
            </button>
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-ink-900">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${overall}%` }} />
        </div>
        <p className="mt-2 text-xs text-ink-300">
          Одновременно не больше 2 запросов к ElevenLabs и 2 к fal.ai. При ошибке задача повторяется автоматически до 3 раз.
        </p>
      </div>

      {jobs.length === 0 ? (
        <div className="panel p-10 text-center text-sm text-ink-300">Очередь пуста.</div>
      ) : (
        <div className="panel overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-ink-900 text-left text-[11px] uppercase tracking-wider text-ink-300">
              <tr>
                <th className="w-14 px-4 py-2">Сцена</th>
                <th className="w-28 px-2 py-2">Задача</th>
                <th className="w-32 px-2 py-2">Статус</th>
                <th className="w-40 px-2 py-2">Прогресс</th>
                <th className="px-2 py-2">Детали</th>
                <th className="w-12 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {jobs.map((j) => {
                const st = STATUS[j.status];
                return (
                  <tr key={j.id}>
                    <td className="px-4 py-2 text-ink-300">{j.scene?.n ?? "—"}</td>
                    <td className="px-2 py-2 text-ink-100">
                      <span className="flex items-center gap-1.5">
                        {j.type === "tts" ? <AudioLines size={14} /> : <ImageIcon size={14} />}
                        {j.type === "tts" ? "Озвучка" : "Картинка"}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${st.cls}`}>
                        <st.Icon size={12} className={j.status === "running" ? "animate-spin" : ""} /> {st.label}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <div className="h-1.5 overflow-hidden rounded-full bg-ink-900">
                        <div
                          className={`h-full transition-all ${j.status === "error" ? "bg-red-400" : j.status === "done" ? "bg-emerald-400" : "bg-accent"}`}
                          style={{ width: `${j.status === "done" ? 100 : j.progress}%` }}
                        />
                      </div>
                    </td>
                    <td className="max-w-0 truncate px-2 py-2 text-xs" title={j.error ?? j.scene?.text}>
                      {j.error ? (
                        <span className="text-red-300">
                          {j.status === "pending" ? `попытка ${j.attempts}/3 не удалась: ` : ""}
                          {j.error}
                        </span>
                      ) : (
                        <span className="text-ink-300">{j.scene?.text}</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {j.status === "error" && (
                        <button className="rounded p-1 text-ink-200 hover:bg-ink-700" title="Повторить" onClick={() => act(() => retry(j.id))}>
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
