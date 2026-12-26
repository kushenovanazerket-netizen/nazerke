"use client";

import { Loader2, Smile } from "lucide-react";

/** Одной кнопкой добавляет эмоции в промпты всех сцен, кроме отмеченных «Не менять». */
export function EmotionBar({
  count,
  locked,
  busy,
  working,
  result,
  onStart,
}: {
  count: number;
  locked: number;
  busy: boolean;
  working: boolean;
  result: string | null;
  onStart: () => void;
}) {
  return (
    <div className="panel grid gap-3 p-4">
      <div className="flex items-center gap-2">
        <Smile size={17} className="text-accent" />
        <h2 className="font-semibold text-white">Эмоции</h2>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={busy || working || count === 0} onClick={onStart}>
          {working && <Loader2 size={15} className="animate-spin" />}
          {working ? "Claude пишет эмоции…" : `Добавить эмоции: ${count} сц.`}
        </button>
        <span className="text-xs text-ink-300">
          Claude добавит эмоции и опасность истории (например, мороз) в промпт каждой картинки, это несколько центов с баланса Anthropic. Текст диктора не изменится.
          {locked > 0 ? ` Отмечено «Не менять»: ${locked}.` : " Удачную сцену отметьте «Не менять», и она останется как есть."}
        </span>
      </div>
      {result && <p className="text-sm text-emerald-300">{result}</p>}
    </div>
  );
}
