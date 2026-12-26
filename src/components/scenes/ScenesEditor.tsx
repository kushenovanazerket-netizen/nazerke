"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertTriangle, AudioLines, Clapperboard, GripVertical, ImageIcon, Loader2, Plus, Trash2 } from "lucide-react";
import { addEmotions, addScene, deleteScene, reorderScenes, updateScene } from "@/app/scenes/actions";
import { animateScenes, enqueueOne, redrawScenes } from "@/app/queue/actions";
import { formatUsd, maxCost } from "@/lib/video-models";
import { castFor, isImageOutdated, sceneImageCost, type Hero } from "@/lib/cast";
import { EmotionBar } from "./EmotionBar";
import { HeroBar } from "./HeroBar";
import { AnimateBar } from "./AnimateBar";
import { HOOK_MAX_SECONDS } from "@/lib/script";
import { formatDuration, SUBTITLE_POSITIONS } from "@/lib/format";

export type SceneData = {
  id: string;
  text: string;
  visualPrompt: string;
  seconds: number;
  audioPath?: string | null;
  audioSeconds?: number | null;
  imagePath?: string | null;
  imageRefs?: string;
  imagePrompt?: string | null;
  locked?: boolean;
  videoPath?: string | null;
  subtitlePosition?: string;
  version?: number;
};

type MediaJob = { sceneId: string; type: string; status: "pending" | "running" | "done" | "error"; progress: number; error: string | null };

export function ScenesEditor({
  projectId,
  initial,
  targetSeconds,
  heroes,
  falModel,
  subtitleDefault,
  videoModel,
  hasFalKey,
}: {
  projectId: string;
  initial: SceneData[];
  targetSeconds: number;
  heroes: Hero[];
  falModel: string;
  /** место субтитров из настроек рендера; null — субтитров нет или это не Shorts */
  subtitleDefault: string | null;
  videoModel: string;
  hasFalKey: boolean;
}) {
  const router = useRouter();
  const [model, setModel] = useState(videoModel);
  const [videoJobs, setVideoJobs] = useState<Map<string, MediaJob>>(new Map());
  const [drawing, setDrawing] = useState<Set<string>>(new Set());
  const doneCount = useRef<number | null>(null);
  const [scenes, setScenes] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [emotionResult, setEmotionResult] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Файлы берём из свежих данных сервера, а не из состояния: они появляются, пока страница открыта.
  const files = new Map(initial.map((s) => [s.id, s]));
  const live = (s: SceneData): SceneData => {
    const f = files.get(s.id);
    return f ? { ...s, imagePath: f.imagePath, imageRefs: f.imageRefs, imagePrompt: f.imagePrompt, videoPath: f.videoPath, version: f.version } : s;
  };

  const loadJobs = useCallback(async () => {
    const res = await fetch("/api/queue", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const jobs = ((await res.json()).jobs as MediaJob[]).filter((j) => (j.type === "video" || j.type === "image") && j.sceneId);
    setVideoJobs(new Map(jobs.filter((j) => j.type === "video").map((j) => [j.sceneId, j])));
    setDrawing(new Set(jobs.filter((j) => j.type === "image" && (j.status === "pending" || j.status === "running")).map((j) => j.sceneId)));
    const done = jobs.filter((j) => j.status === "done").length;
    if (doneCount.current !== null && done > doneCount.current) router.refresh();
    doneCount.current = done;
  }, [router]);

  const working = drawing.size > 0 || [...videoJobs.values()].some((j) => j.status === "pending" || j.status === "running");
  useEffect(() => {
    const first = setTimeout(loadJobs, 0);
    const timer = working ? setInterval(loadJobs, 3000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [loadJobs, working]);

  const isActive = (id: string) => ["pending", "running"].includes(videoJobs.get(id)?.status ?? "");
  const current = scenes.map(live);
  const ready = current.filter((s) => s.imagePath && !s.videoPath && !isActive(s.id) && !drawing.has(s.id));
  const outdated = current.filter((s) => !s.locked && isImageOutdated(s, heroes) && !isActive(s.id) && !drawing.has(s.id));
  const emotional = current.filter((s) => !s.locked && s.visualPrompt.trim());
  const imageCost = (s: SceneData) => sceneImageCost(s.visualPrompt, heroes, falModel);
  const redrawCost = outdated.reduce((sum, s) => sum + imageCost(s), 0);
  const cost = ready.reduce((sum, s) => sum + maxCost(s.seconds, model), 0);

  function animate(list: SceneData[]) {
    run(async () => {
      const r = await animateScenes(list.map((s) => s.id), model, list.reduce((sum, s) => sum + maxCost(s.seconds, model), 0));
      if (r.error) throw new Error(r.error);
      await loadJobs();
    });
  }

  async function emotions() {
    setWriting(true);
    setError(null);
    setEmotionResult(null);
    try {
      const { prompts, error } = await addEmotions();
      if (error) throw new Error(error);
      setScenes((prev) => prev.map((s) => (prompts[s.id] ? { ...s, visualPrompt: prompts[s.id] } : s)));
      const done = Object.keys(prompts).length;
      const left = emotional.length - done;
      setEmotionResult(
        `Промпты обновлены: ${done} сц.` +
          (left > 0 ? ` Без изменений: ${left}.` : "") +
          (done > 0 ? " Теперь перерисуйте картинки, потом оживите сцены." : ""),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось добавить эмоции");
    } finally {
      setWriting(false);
    }
  }

  function redraw() {
    run(async () => {
      const r = await redrawScenes(outdated.map((s) => s.id), redrawCost);
      if (r.error) throw new Error(r.error);
      await loadJobs();
    });
  }

  const total = scenes.reduce((s, x) => s + x.seconds, 0);

  function run(fn: () => Promise<unknown>) {
    start(async () => {
      try {
        setError(null);
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Не удалось сохранить");
      }
    });
  }

  function patch(id: string, fields: Partial<SceneData>) {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...fields } : s)));
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = scenes.findIndex((s) => s.id === active.id);
    const to = scenes.findIndex((s) => s.id === over.id);
    const next = arrayMove(scenes, from, to);
    setScenes(next);
    run(() => reorderScenes(projectId, next.map((s) => s.id)));
  }

  function insertAfter(index?: number) {
    run(async () => {
      const id = await addScene(projectId, index);
      setScenes((prev) => {
        const at = index === undefined ? prev.length : index + 1;
        const copy = [...prev];
        copy.splice(at, 0, { id, text: "", visualPrompt: "", seconds: 5 });
        return copy;
      });
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="text-ink-200">
          Сцен: <b className="text-white">{scenes.length}</b>
        </span>
        <span className="text-ink-200">
          Хронометраж: <b className="text-white">{formatDuration(total)}</b>
          <span className="text-ink-300"> / цель {formatDuration(targetSeconds)}</span>
        </span>
        {error && <span className="text-red-300">{error}</span>}
        <button className="btn-ghost ml-auto py-1.5" onClick={() => insertAfter()}>
          <Plus size={15} /> Сцена в конец
        </button>
      </div>

      {scenes.length > 0 && (
        <EmotionBar
          count={emotional.length}
          locked={current.filter((s) => s.locked).length}
          busy={saving}
          working={writing}
          result={emotionResult}
          onStart={() => void emotions()}
        />
      )}

      {scenes.length > 0 &&
        (hasFalKey ? (
          <>
          <HeroBar heroes={heroes} outdated={outdated.length} cost={redrawCost} busy={saving} onRedraw={redraw} />
          <AnimateBar
            model={model}
            onModel={setModel}
            ready={ready.length}
            animated={current.filter((s) => s.videoPath).length}
            total={scenes.length}
            cost={cost}
            busy={saving}
            onStart={() => animate(ready)}
          />
          </>
        ) : (
          <p className="text-sm text-amber-300">FAL_KEY не задан в .env.local, оживить сцены нельзя.</p>
        ))}

      {scenes.length === 0 ? (
        <div className="panel p-10 text-center text-sm text-ink-300">
          Сцен пока нет. Напишите сценарий в «AI-сценаристе» и нажмите «Применить к сценам проекта» или добавьте сцену вручную.
        </div>
      ) : (
        <DndContext id="scenes" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={scenes.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ol className="grid gap-3">
              {current.map((s, i) => (
                <SceneRow
                  key={s.id}
                  projectId={projectId}
                  scene={s}
                  index={i}
                  cast={castFor(s.visualPrompt, heroes).map((h) => h.name)}
                  drawing={drawing.has(s.id)}
                  imagePrice={imageCost(s)}
                  job={videoJobs.get(s.id)}
                  price={hasFalKey ? maxCost(s.seconds, model) : null}
                  subtitleDefault={subtitleDefault}
                  onQueued={() => void loadJobs()}
                  onAnimate={() => animate([s])}
                  onChange={(f) => patch(s.id, f)}
                  onSave={(f) => run(() => updateScene(s.id, f))}
                  onDelete={() => {
                    setScenes((prev) => prev.filter((x) => x.id !== s.id));
                    run(() => deleteScene(s.id));
                  }}
                  onInsertAfter={() => insertAfter(i)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function SceneRow({
  projectId,
  scene,
  index,
  cast,
  drawing,
  imagePrice,
  subtitleDefault,
  onQueued,
  job,
  price,
  onAnimate,
  onChange,
  onSave,
  onDelete,
  onInsertAfter,
}: {
  projectId: string;
  scene: SceneData;
  index: number;
  cast: string[];
  drawing: boolean;
  imagePrice: number;
  subtitleDefault: string | null;
  onQueued: () => void;
  job?: MediaJob;
  price: number | null;
  onAnimate: () => void;
  onChange: (f: Partial<SceneData>) => void;
  onSave: (f: Partial<SceneData>) => void;
  onDelete: () => void;
  onInsertAfter: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: scene.id });
  const hookTooLong = index === 0 && scene.seconds > HOOK_MAX_SECONDS;
  const words = scene.text.trim() ? scene.text.trim().split(/\s+/).length : 0;
  const [queued, setQueued] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [moved, setMoved] = useState(false);
  const animating = job?.status === "pending" || job?.status === "running";
  const media = (p: string) => `/api/media/${projectId}/${p}?v=${scene.version ?? 0}`;
  const queue = (type: "tts" | "image") => {
    if (type === "tts") setQueued("Озвучка в очереди");
    void enqueueOne(scene.id, type).then(onQueued);
  };

  return (
    <li
      ref={setNodeRef}
      id={`scene-${scene.id}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`panel grid scroll-mt-6 grid-cols-[auto_minmax(0,1fr)] gap-3 p-3 target:ring-1 target:ring-accent ${isDragging ? "relative z-10 shadow-2xl ring-1 ring-accent" : ""}`}
    >
      <div className="flex flex-col items-center gap-2 pt-1">
        <button
          className="cursor-grab touch-none rounded p-1 text-ink-300 hover:bg-ink-700 hover:text-white active:cursor-grabbing"
          title="Перетащите, чтобы изменить порядок"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} />
        </button>
        <span className="text-sm font-semibold text-ink-300">{index + 1}</span>
      </div>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {index === 0 && (
            <span className="rounded bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">ХУК</span>
          )}
          {hookTooLong && (
            <span className="flex items-center gap-1 text-xs text-amber-300">
              <AlertTriangle size={13} /> Хук длиннее {HOOK_MAX_SECONDS} сек
            </span>
          )}
          <label className="ml-auto flex items-center gap-1.5 text-xs text-ink-300" title="Общие кнопки «Добавить эмоции» и «Перерисовать картинки» не тронут эту сцену">
            <input
              type="checkbox"
              className="accent-accent"
              checked={scene.locked ?? false}
              onChange={(e) => {
                onChange({ locked: e.target.checked });
                onSave({ locked: e.target.checked });
              }}
            />
            Не менять
          </label>
          <span className="text-xs text-ink-300">{words} слов</span>
          {subtitleDefault !== null && (
            <label className="flex items-center gap-1.5 text-xs text-ink-300">
              Субтитры
              <select
                className="field w-auto px-2 py-1"
                value={scene.subtitlePosition ?? ""}
                onChange={(e) => {
                  onChange({ subtitlePosition: e.target.value });
                  onSave({ subtitlePosition: e.target.value });
                  setMoved(true);
                }}
              >
                <option value="">Как у всех ({SUBTITLE_POSITIONS.find((p) => p.id === subtitleDefault)?.label.toLowerCase()})</option>
                {SUBTITLE_POSITIONS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>
          )}
          <label className="flex items-center gap-1.5 text-xs text-ink-300">
            сек
            <input
              type="number"
              min={0.5}
              step={0.5}
              className={`field w-20 px-2 py-1 text-right ${hookTooLong ? "border-amber-400/60" : ""}`}
              value={scene.seconds}
              onChange={(e) => onChange({ seconds: Number(e.target.value) })}
              onBlur={(e) => onSave({ seconds: Number(e.target.value) })}
            />
          </label>
          <button className="rounded p-1.5 text-ink-300 hover:bg-ink-700 hover:text-white" title="Добавить сцену после" onClick={onInsertAfter}>
            <Plus size={15} />
          </button>
          <button className="rounded p-1.5 text-ink-300 hover:bg-red-500/20 hover:text-red-300" title="Удалить сцену" onClick={onDelete}>
            <Trash2 size={15} />
          </button>
        </div>
        {moved && <p className="text-right text-xs text-accent">Чтобы увидеть новое место, нажмите «Собрать заново» в «Очереди». Это бесплатно.</p>}
        <textarea
          rows={2}
          className="field resize-y"
          placeholder="Текст диктора"
          value={scene.text}
          onChange={(e) => onChange({ text: e.target.value })}
          onBlur={(e) => onSave({ text: e.target.value })}
        />
        <textarea
          rows={2}
          className="field resize-y font-mono text-xs text-ink-200"
          placeholder="Промпт картинки (на английском)"
          value={scene.visualPrompt}
          onChange={(e) => onChange({ visualPrompt: e.target.value })}
          onBlur={(e) => onSave({ visualPrompt: e.target.value })}
        />
        {scene.imagePath && scene.imagePrompt != null && scene.imagePrompt !== scene.visualPrompt && !drawing && (
          <p className="text-xs text-amber-300">
            Картинка нарисована по прежнему промпту.{" "}
            <button
              className="text-accent hover:underline"
              onClick={() => {
                onChange({ visualPrompt: scene.imagePrompt ?? "" });
                onSave({ visualPrompt: scene.imagePrompt ?? "" });
              }}
            >
              Вернуть прежний промпт
            </button>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {scene.imagePath ? (
            <a href={media(scene.imagePath)} target="_blank" rel="noreferrer" title="Открыть картинку">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={media(scene.imagePath)} alt="" className="h-16 rounded-md border border-ink-600 object-cover" />
            </a>
          ) : (
            <span className="grid h-16 w-28 place-items-center rounded-md border border-dashed border-ink-600 text-[11px] text-ink-300">
              нет картинки
            </span>
          )}
          {scene.videoPath && (
            <video src={media(scene.videoPath)} controls muted loop playsInline preload="metadata" className="h-40 rounded-md border border-accent/50 bg-black" />
          )}
          {scene.audioPath ? (
            <div className="flex items-center gap-2">
              <audio controls preload="none" src={media(scene.audioPath)} className="h-9 w-64" />
              {scene.audioSeconds != null && (
                <span className="text-xs text-ink-300">аудио {scene.audioSeconds.toFixed(1)} с</span>
              )}
            </div>
          ) : (
            <span className="text-xs text-ink-300">нет озвучки</span>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            {cast.length > 0 && <span className="text-xs text-emerald-300">Герои: {cast.join(", ")}</span>}
            {drawing && <span className="text-xs text-accent">Рисуется…</span>}
            {queued && <span className="text-xs text-accent">{queued}</span>}
            <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => queue("tts")} disabled={!scene.text.trim()}>
              <AudioLines size={13} /> {scene.audioPath ? "Переозвучить" : "Озвучить"}
            </button>
            <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => queue("image")} disabled={!scene.visualPrompt.trim() || drawing || animating}>
              <ImageIcon size={13} /> {scene.imagePath ? "Новая картинка" : "Картинка"} · до {formatUsd(imagePrice)}
            </button>
            {scene.imagePath && price !== null && !confirm && (
              <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => setConfirm(true)} disabled={animating || drawing}>
                {animating ? <Loader2 size={13} className="animate-spin" /> : <Clapperboard size={13} />}
                {animating ? `Оживает… ${job?.progress ?? 0}%` : `${scene.videoPath ? "Оживить заново" : "Оживить"} · до ${formatUsd(price)}`}
              </button>
            )}
          </span>
        </div>
        {confirm && price !== null && (
          <div className="flex flex-wrap items-center justify-end gap-2 text-sm text-amber-200">
            С баланса fal.ai спишется до {formatUsd(price)}. Оживить эту сцену?
            <button
              className="btn-primary px-3 py-1 text-xs"
              onClick={() => {
                setConfirm(false);
                onAnimate();
              }}
            >
              Да, оживить
            </button>
            <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setConfirm(false)}>
              Отмена
            </button>
          </div>
        )}
        {job?.status === "error" && <p className="text-right text-xs text-red-300">Не оживилась: {job.error}</p>}
      </div>
    </li>
  );
}
