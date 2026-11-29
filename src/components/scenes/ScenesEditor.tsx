"use client";

import { useState, useTransition } from "react";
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
import { AlertTriangle, AudioLines, GripVertical, ImageIcon, Plus, Trash2 } from "lucide-react";
import { addScene, deleteScene, reorderScenes, updateScene } from "@/app/scenes/actions";
import { enqueueOne } from "@/app/queue/actions";
import { HOOK_MAX_SECONDS } from "@/lib/script";
import { formatDuration } from "@/lib/format";

export type SceneData = {
  id: string;
  text: string;
  visualPrompt: string;
  seconds: number;
  audioPath?: string | null;
  audioSeconds?: number | null;
  imagePath?: string | null;
  version?: number;
};

export function ScenesEditor({
  projectId,
  initial,
  targetSeconds,
}: {
  projectId: string;
  initial: SceneData[];
  targetSeconds: number;
}) {
  const [scenes, setScenes] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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

      {scenes.length === 0 ? (
        <div className="panel p-10 text-center text-sm text-ink-300">
          Сцен пока нет. Напишите сценарий в «AI-сценаристе» и нажмите «Применить к сценам проекта» или добавьте сцену вручную.
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={scenes.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ol className="grid gap-3">
              {scenes.map((s, i) => (
                <SceneRow
                  key={s.id}
                  projectId={projectId}
                  scene={s}
                  index={i}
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
  onChange,
  onSave,
  onDelete,
  onInsertAfter,
}: {
  projectId: string;
  scene: SceneData;
  index: number;
  onChange: (f: Partial<SceneData>) => void;
  onSave: (f: Partial<SceneData>) => void;
  onDelete: () => void;
  onInsertAfter: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: scene.id });
  const hookTooLong = index === 0 && scene.seconds > HOOK_MAX_SECONDS;
  const words = scene.text.trim() ? scene.text.trim().split(/\s+/).length : 0;
  const [queued, setQueued] = useState<string | null>(null);
  const media = (p: string) => `/api/media/${projectId}/${p}?v=${scene.version ?? 0}`;
  const queue = (type: "tts" | "image") => {
    setQueued(type === "tts" ? "Озвучка в очереди" : "Картинка в очереди");
    void enqueueOne(scene.id, type);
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
          <span className="ml-auto text-xs text-ink-300">{words} слов</span>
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
            {queued && <span className="text-xs text-accent">{queued}</span>}
            <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => queue("tts")} disabled={!scene.text.trim()}>
              <AudioLines size={13} /> {scene.audioPath ? "Переозвучить" : "Озвучить"}
            </button>
            <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => queue("image")} disabled={!scene.visualPrompt.trim()}>
              <ImageIcon size={13} /> {scene.imagePath ? "Новая картинка" : "Картинка"}
            </button>
          </span>
        </div>
      </div>
    </li>
  );
}
