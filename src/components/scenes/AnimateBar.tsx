"use client";

import { useState } from "react";
import { Clapperboard } from "lucide-react";
import { VIDEO_MODELS, formatUsd } from "@/lib/video-models";

/** Выбор модели и запуск анимации всех сцен. Платный запуск только после подтверждения цены. */
export function AnimateBar({
  model,
  onModel,
  ready,
  animated,
  total,
  cost,
  busy,
  onStart,
}: {
  model: string;
  onModel: (id: string) => void;
  ready: number;
  animated: number;
  total: number;
  cost: number;
  busy: boolean;
  onStart: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="panel grid gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Clapperboard size={17} className="text-accent" />
        <h2 className="font-semibold text-white">Оживить сцены</h2>
        <span className="text-xs text-ink-300">
          картинка превращается в движущийся клип · оживлено {animated} из {total}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="field w-auto"
          aria-label="Модель видео"
          value={model}
          onChange={(e) => {
            setConfirm(false);
            onModel(e.target.value);
          }}
        >
          {VIDEO_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} · ${m.usd}/сек
            </option>
          ))}
        </select>
        {confirm && ready > 0 ? (
          <>
            <span className="text-sm text-amber-200">
              С баланса fal.ai спишется до {formatUsd(cost)} за {ready} сц. Начать?
            </span>
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                setConfirm(false);
                onStart();
              }}
            >
              Да, оживить
            </button>
            <button className="btn-ghost" onClick={() => setConfirm(false)}>
              Отмена
            </button>
          </>
        ) : (
          <button className="btn-ghost" disabled={busy || ready === 0} onClick={() => setConfirm(true)}>
            {ready > 0 ? `Оживить остальные: ${ready} сц., до ${formatUsd(cost)}` : "Нет сцен для оживления"}
          </button>
        )}
      </div>
      <p className="text-xs text-ink-300">
        Сначала сделайте озвучку, от неё зависит длина клипа, и попробуйте одну сцену кнопкой «Оживить» под ней. Цена примерная,
        точная видна на fal.ai. Сцены без клипа останутся картинкой с медленным зумом.
      </p>
    </div>
  );
}
