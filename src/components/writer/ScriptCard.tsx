"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, Clock, Copy, Download } from "lucide-react";
import { applyScript } from "@/app/writer/actions";
import { HOOK_MAX_SECONDS, parseScript, scriptStats } from "@/lib/script";
import { formatDuration } from "@/lib/format";

export function ScriptCard({
  messageId,
  text,
  targetSeconds,
}: {
  messageId: string;
  text: string;
  targetSeconds: number;
}) {
  const script = parseScript(text);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!script) {
    return <pre className="whitespace-pre-wrap text-xs text-ink-200">{text}</pre>;
  }
  const { total, warnings } = scriptStats(script, targetSeconds);

  return (
    <div className="grid gap-4">
      <div>
        <div className="text-[11px] uppercase tracking-wider text-ink-300">Название</div>
        <div className="text-lg font-semibold text-white">{script.title}</div>
      </div>
      <div className="rounded-lg border border-accent/30 bg-accent/10 p-3">
        <div className="mb-1 text-[11px] uppercase tracking-wider text-accent">Хук</div>
        <div className="text-sm text-ink-100">{script.hook}</div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-300">
        <span className="flex items-center gap-1.5">
          <Clock size={13} /> {formatDuration(total)} из {formatDuration(targetSeconds)}
        </span>
        <span>{script.scenes.length} сцен</span>
        {warnings.length === 0 ? (
          <span className="flex items-center gap-1.5 text-emerald-300">
            <Check size={13} /> хук ≤ {HOOK_MAX_SECONDS} сек, длительность в норме
          </span>
        ) : (
          warnings.map((w) => (
            <span key={w} className="flex items-center gap-1.5 text-amber-300">
              <AlertTriangle size={13} /> {w}
            </span>
          ))
        )}
      </div>

      <ol className="grid gap-2">
        {script.scenes.map((s, i) => (
          <li key={i} className="grid grid-cols-[2rem_minmax(0,1fr)_3.5rem] gap-3 rounded-lg bg-ink-900 p-3">
            <span className="text-sm font-semibold text-ink-300">{i + 1}</span>
            <div className="min-w-0">
              <p className="text-sm text-ink-100">{s.text}</p>
              <p className="mt-1.5 text-xs italic text-ink-300">🎨 {s.visual_prompt}</p>
            </div>
            <span
              className={`text-right text-sm tabular-nums ${
                i === 0 && s.seconds > HOOK_MAX_SECONDS ? "text-amber-300" : "text-ink-200"
              }`}
            >
              {s.seconds}с
            </span>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await applyScript(messageId);
              setResult(r.ok ? `Сохранено ${r.count} сцен в проект` : (r.error ?? "Ошибка"));
            })
          }
        >
          <Download size={15} /> {pending ? "Сохраняю…" : "Применить к сценам проекта"}
        </button>
        <button
          className="btn-ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(JSON.stringify(script, null, 2));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Copy size={15} /> {copied ? "Скопировано" : "JSON"}
        </button>
        {result && <span className="text-sm text-ink-200">{result}</span>}
      </div>
    </div>
  );
}
