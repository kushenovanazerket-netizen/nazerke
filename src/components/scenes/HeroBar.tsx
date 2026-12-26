"use client";

import { useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import type { Hero } from "@/lib/cast";
import { formatUsd } from "@/lib/video-models";

/** Показывает, по чьим образцам рисуются сцены, и предлагает перерисовать устаревшие картинки. */
export function HeroBar({
  heroes,
  outdated,
  cost,
  busy,
  onRedraw,
}: {
  heroes: Hero[];
  outdated: number;
  cost: number;
  busy: boolean;
  onRedraw: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="panel grid gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Users size={17} className="text-accent" />
        <h2 className="font-semibold text-white">Герои</h2>
        {heroes.map((h) => (
          <span key={h.image} className="flex items-center gap-1.5 text-sm text-ink-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/characters/${h.image}`} alt="" className="size-8 rounded-full border border-ink-600 object-cover object-top" />
            {h.name}
          </span>
        ))}
        <Link href="/characters" className="ml-auto text-xs text-accent hover:underline">
          Открыть «Персонажи»
        </Link>
      </div>
      {heroes.length === 0 ? (
        <p className="text-sm text-amber-300">
          Образы героев не утверждены, поэтому в разных сценах они могут выглядеть по-разному. Утвердите их в «Персонажах».
        </p>
      ) : (
        outdated === 0 && <p className="text-xs text-ink-300">Сцены, где в промпте есть имя героя, рисуются по его утверждённому образу.</p>
      )}
      {outdated === 0 ? null : confirm ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-amber-200">
          С баланса fal.ai спишется до {formatUsd(cost)}. Старые картинки и клипы этих сцен заменятся. Начать?
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => {
              setConfirm(false);
              onRedraw();
            }}
          >
            Да, перерисовать
          </button>
          <button className="btn-ghost" onClick={() => setConfirm(false)}>
            Отмена
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={busy} onClick={() => setConfirm(true)}>
            Перерисовать картинки: {outdated} сц., до {formatUsd(cost)}
          </button>
          <span className="text-xs text-amber-300">Эти картинки нарисованы по старым промптам или без утверждённых образов. Перерисуйте их до оживления.</span>
        </div>
      )}
    </div>
  );
}
