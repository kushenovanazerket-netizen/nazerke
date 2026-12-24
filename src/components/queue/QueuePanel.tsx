"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, Check, ImageIcon, Loader2, RotateCcw, Sparkles, Trash2, X, Clock, Film, FolderOpen, Send, Clapperboard } from "lucide-react";
import {
  cancelPending,
  clearFinished,
  enqueueAll,
  openProjectFolder,
  retry,
  retryAllErrors,
  saveRenderSettings,
  startRender,
} from "@/app/queue/actions";
import { SUBTITLE_POSITIONS } from "@/lib/format";
import { formatUsd } from "@/lib/video-models";
import { TelegramSection, type TelegramInfo } from "./TelegramSection";

export type RenderInfo = {
  projectId: string;
  folder: string;
  finalAt: string | null;
  finalSeconds: number | null;
  missingAudio: number;
  missingImages: number;
  music: string[];
  settings: { renderMusic: string; musicVolume: string; subtitles: string; subtitlePosition: string };
  shorts: boolean;
  ffmpeg: boolean;
};

export type JobView = {
  id: string;
  type: "tts" | "image" | "video" | "render" | "telegram";
  status: "pending" | "running" | "done" | "error";
  progress: number;
  attempts: number;
  error: string | null;
  sceneId: string | null;
  canRetry: boolean;
  scene: { n: number; text: string } | null;
};

const STATUS = {
  pending: { label: "ожидание", cls: "bg-ink-700 text-ink-200", Icon: Clock },
  running: { label: "в работе", cls: "bg-accent/20 text-accent", Icon: Loader2 },
  done: { label: "готово", cls: "bg-emerald-500/15 text-emerald-300", Icon: Check },
  error: { label: "ошибка", cls: "bg-red-500/15 text-red-300", Icon: X },
} as const;

export function QueuePanel({
  blockers,
  sceneCount,
  imageCost,
  render,
  telegram,
}: {
  blockers: string[];
  sceneCount: number;
  /** цена картинок в долларах: только недостающие и все */
  imageCost: { missing: number; all: number };
  render: RenderInfo;
  telegram: TelegramInfo;
}) {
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
  const renderJob = [...jobs].reverse().find((j) => j.type === "render");
  const telegramJob = [...jobs].reverse().find((j) => j.type === "telegram");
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
        <span className="text-xs text-ink-300">Картинки обойдутся до {formatUsd(onlyMissing ? imageCost.missing : imageCost.all)}</span>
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
          Одновременно не больше 2 запросов к ElevenLabs и 2 к fal.ai. При ошибке озвучка и картинки повторяются автоматически до 3 раз. Оживить сцены можно в разделе «Сцены».
        </p>
      </div>

      <RenderSection info={render} job={renderJob} sceneCount={sceneCount} onStart={() => act(startRender)} busy={pending} />
      <TelegramSection info={telegram} job={telegramJob} rendering={renderJob?.status === "pending" || renderJob?.status === "running"} reload={load} />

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
                        {j.type === "tts" ? <AudioLines size={14} /> : j.type === "image" ? <ImageIcon size={14} /> : j.type === "video" ? <Clapperboard size={14} /> : j.type === "telegram" ? <Send size={14} /> : <Film size={14} />}
                        {j.type === "tts" ? "Озвучка" : j.type === "image" ? "Картинка" : j.type === "video" ? "Оживление" : j.type === "telegram" ? "Telegram" : "Рендер"}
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
                        <span className="text-ink-300">{!j.scene ? "final.mp4" : j.scene?.text}</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {j.status === "error" && j.canRetry && (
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

function RenderSection({
  info,
  job,
  sceneCount,
  onStart,
  busy,
}: {
  info: RenderInfo;
  job?: JobView;
  sceneCount: number;
  onStart: () => void;
  busy: boolean;
}) {
  const router = useRouter();
  const [music, setMusic] = useState(info.settings.renderMusic);
  const [volume, setVolume] = useState(Number(info.settings.musicVolume) || 0.25);
  const [subs, setSubs] = useState(info.settings.subtitles);
  const [subsPosition, setSubsPosition] = useState(info.settings.subtitlePosition);
  const [folderNote, setFolderNote] = useState<string | null>(null);
  const running = job && (job.status === "pending" || job.status === "running");
  const lastDone = job?.status;

  useEffect(() => {
    if (lastDone === "done") router.refresh();
  }, [lastDone, router]);

  async function start() {
    await saveRenderSettings({ renderMusic: music, musicVolume: String(volume), subtitles: subs, subtitlePosition: subsPosition });
    onStart();
  }

  return (
    <div className="panel grid gap-4 p-5">
      <div className="flex items-center gap-2">
        <Film size={18} className="text-accent" />
        <h2 className="font-semibold text-white">Рендер видео</h2>
        <span className="text-xs text-ink-300">картинка + голос, медленный зум, плавные переходы, музыка с приглушением под голос</span>
      </div>

      {(info.missingAudio > 0 || info.missingImages > 0) && sceneCount > 0 && (
        <div className="text-sm text-amber-300">
          {info.missingAudio > 0 && <div>• Без озвучки: {info.missingAudio} сцен (будет тишина)</div>}
          {info.missingImages > 0 && <div>• Без картинки: {info.missingImages} сцен (будет чёрный фон)</div>}
        </div>
      )}
      {!info.ffmpeg && <div className="text-sm text-red-300">ffmpeg не найден — установите его (см. «Настройки»).</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <label>
          <span className="label">Фоновая музыка</span>
          <select className="field" value={music} onChange={(e) => setMusic(e.target.value)}>
            <option value="auto">Случайный трек из /music</option>
            <option value="none">Без музыки</option>
            {info.music.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          {info.music.length === 0 && <span className="mt-1 block text-xs text-ink-300">Папка /music пуста — положите туда mp3.</span>}
        </label>
        <label>
          <span className="label">Громкость музыки: {Math.round(volume * 100)}%</span>
          <input type="range" min={0} max={0.6} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="mt-3 w-full accent-accent" />
        </label>
        <label>
          <span className="label">Субтитры</span>
          <select className="field" value={subs} onChange={(e) => setSubs(e.target.value)}>
            <option value="auto">Авто (крупные, только для Shorts)</option>
            <option value="on">Включить</option>
            <option value="off">Выключить</option>
          </select>
          {info.shorts && subs !== "off" && (
            <select className="field mt-2" aria-label="Место субтитров" value={subsPosition} onChange={(e) => setSubsPosition(e.target.value)}>
              {SUBTITLE_POSITIONS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          )}
          {info.shorts && subs !== "off" && (
            <span className="mt-1 block text-xs text-ink-300">Для отдельной сцены место можно поменять в «Сценах», поле «Субтитры».</span>
          )}
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={busy || running || sceneCount === 0 || !info.ffmpeg} onClick={start}>
          {running ? <Loader2 size={15} className="animate-spin" /> : <Film size={15} />}
          {running ? `Рендер… ${job?.status === "running" ? job.progress : 0}%` : info.finalAt ? "Собрать заново" : "Собрать видео"}
        </button>
        <button
          className="btn-ghost"
          onClick={async () => {
            const r = await openProjectFolder();
            setFolderNote(r.ok ? null : `Откройте вручную: ${r.dir}`);
          }}
        >
          <FolderOpen size={15} /> Открыть папку
        </button>
        {folderNote && <span className="text-xs text-ink-300">{folderNote}</span>}
        {job?.status === "error" && <span className="text-sm text-red-300">Ошибка рендера: {job.error}</span>}
      </div>
      {running && (
        <div className="h-2 overflow-hidden rounded-full bg-ink-900">
          <div className="h-full bg-accent transition-all" style={{ width: `${job?.progress ?? 0}%` }} />
        </div>
      )}

      {info.finalAt && (
        <div className="grid gap-2">
          <video
            key={info.finalAt}
            controls
            preload="metadata"
            src={`/api/media/${info.projectId}/final.mp4?v=${new Date(info.finalAt).getTime()}`}
            className={`rounded-lg border border-ink-700 bg-black ${info.shorts ? "max-h-[70vh] w-auto justify-self-start" : "w-full max-w-3xl"}`}
          />
          <div className="text-xs text-ink-300">
            {info.folder}/final.mp4 · собрано {new Date(info.finalAt).toLocaleString("ru-RU")}
          </div>
        </div>
      )}
    </div>
  );
}
