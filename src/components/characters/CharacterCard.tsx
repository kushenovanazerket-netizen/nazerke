"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import {
  approveCharacter,
  deleteCharacter,
  drawCharacter,
  updateCharacter,
  uploadCharacter,
  type HeroResult,
} from "@/app/characters/actions";
import { formatUsd } from "@/lib/video-models";

type Character = { id: string; name: string; description: string; image: string | null; candidate: string | null };

export function CharacterCard({ character: c, price, hasKey }: { character: Character; price: number; hasKey: boolean }) {
  const [name, setName] = useState(c.name);
  const [description, setDescription] = useState(c.description);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<HeroResult>) => start(async () => setError((await fn()).error ?? null));
  const save = () => updateCharacter(c.id, { name, description });
  // Отдельно от run: иначе сохранение при уходе из поля блокировало бы кнопку, на которую нажали.
  const saveOnBlur = () => {
    if (name === c.name && description === c.description) return;
    void save().then((r) => setError(r.error ?? null));
  };

  return (
    <section className="panel grid content-start gap-4 p-5">
      <div className="grid grid-cols-2 gap-3">
        <Picture file={c.image} label={c.image ? "Утверждённый образ" : "Образ не утверждён"} approved />
        <Picture file={c.candidate} label={c.candidate ? "Новый вариант" : "Здесь появится вариант"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {c.candidate && (
          <button className="btn-primary" disabled={pending} onClick={() => run(() => approveCharacter(c.id))}>
            <Check size={15} /> Утвердить вариант
          </button>
        )}
        <button
          className={c.candidate ? "btn-ghost" : "btn-primary"}
          disabled={pending || !hasKey || !description.trim()}
          onClick={() =>
            run(async () => {
              const saved = await save();
              return saved.error ? saved : drawCharacter(c.id);
            })
          }
        >
          {pending ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {c.candidate ? "Другой вариант" : "Нарисовать"} · до {formatUsd(price)}
        </button>
        <label className={`btn-ghost ${pending ? "pointer-events-none opacity-50" : ""}`}>
          <Upload size={15} /> Своя картинка
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const form = new FormData();
              form.set("image", file);
              run(() => uploadCharacter(c.id, form));
            }}
          />
        </label>
      </div>
      {!hasKey && <p className="text-sm text-amber-300">FAL_KEY не задан в .env.local, рисовать нельзя.</p>}
      {error && <p className="text-sm text-red-300">{error}</p>}

      <label>
        <span className="label">Имя, как в промптах сцен (латиницей)</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} onBlur={saveOnBlur} />
      </label>
      <label>
        <span className="label">Внешность и одежда (на английском)</span>
        <textarea rows={3} className="field resize-y" value={description} onChange={(e) => setDescription(e.target.value)} onBlur={saveOnBlur} />
      </label>

      <div className="flex items-center gap-2 text-sm">
        {confirmDelete ? (
          <>
            <span className="text-ink-200">Удалить героя и его картинки?</span>
            <button className="btn-danger px-3 py-1 text-xs" disabled={pending} onClick={() => run(() => deleteCharacter(c.id))}>
              Да, удалить
            </button>
            <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setConfirmDelete(false)}>
              Отмена
            </button>
          </>
        ) : (
          <button className="flex items-center gap-1.5 text-xs text-ink-300 hover:text-red-300" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={13} /> Удалить героя
          </button>
        )}
      </div>
    </section>
  );
}

function Picture({ file, label, approved = false }: { file: string | null; label: string; approved?: boolean }) {
  return (
    <figure className="grid gap-1.5">
      {file ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/characters/${file}`} alt={label} className={`aspect-square w-full rounded-lg border object-cover ${approved ? "border-emerald-400/60" : "border-accent/60"}`} />
      ) : (
        <div className="aspect-square w-full rounded-lg border border-dashed border-ink-600" />
      )}
      <figcaption className={`text-center text-xs ${file && approved ? "text-emerald-300" : "text-ink-300"}`}>{label}</figcaption>
    </figure>
  );
}
