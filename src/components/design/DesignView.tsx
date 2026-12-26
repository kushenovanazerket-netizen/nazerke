"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Copy, FileDown, Loader2, Sparkles } from "lucide-react";
import { generateDesign } from "@/app/design/actions";
import type { DesignVariant } from "@/lib/design";

function CopyButton({ text, label = "Копировать" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-300 hover:bg-ink-700 hover:text-white"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? <Check size={12} /> : <Copy size={12} />} {done ? "Скопировано" : label}
    </button>
  );
}

function Field({ label, text, children }: { label: string; text: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-ink-300">{label}</span>
        <CopyButton text={text} />
      </div>
      {children}
    </div>
  );
}

export function DesignView({
  variants,
  sceneCount,
  hasKey,
}: {
  variants: DesignVariant[];
  sceneCount: number;
  hasKey: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="grid gap-5">
      <div className="panel flex flex-wrap items-center gap-3 p-4">
        <button
          className="btn-primary"
          disabled={pending || !hasKey || sceneCount === 0}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await generateDesign();
              if (!r.ok) setError(r.error ?? "Ошибка");
              router.refresh();
            })
          }
        >
          {pending ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {pending ? "Claude думает…" : variants.length ? "Сгенерировать заново" : "Сгенерировать 3 варианта"}
        </button>
        <a className="btn-ghost" href="/api/export/script" download>
          <FileDown size={15} /> Сценарий .txt
        </a>
        <a className="btn-ghost" href="/api/export/script?prompts=0" download>
          <FileDown size={15} /> Только текст диктора .txt
        </a>
        {!hasKey && <span className="text-sm text-amber-300">ANTHROPIC_API_KEY не задан в .env.local</span>}
        {sceneCount === 0 && <span className="text-sm text-amber-300">В проекте нет сцен</span>}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {variants.length === 0 ? (
        <div className="panel p-10 text-center text-sm text-ink-300">
          Claude прочитает сценарий и предложит 3 варианта названия, описания, тегов и превью.
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          {variants.map((v, i) => (
            <article key={i} className="panel grid content-start gap-4 p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-accent">Вариант {i + 1}</div>

              <div className="relative grid aspect-video place-items-center overflow-hidden rounded-lg bg-gradient-to-br from-ink-700 to-ink-900">
                <span className="px-4 text-center text-4xl font-black uppercase leading-none text-white [text-shadow:0_3px_0_#000,0_0_12px_rgba(0,0,0,.6)]">
                  {v.thumbnail_text}
                </span>
                <span className="absolute bottom-1.5 right-2 text-[10px] text-ink-300">макет текста превью</span>
              </div>

              <Field label="Название" text={v.title}>
                <p className="font-semibold text-white">{v.title}</p>
                <p className="mt-0.5 text-[11px] text-ink-300">{v.title.length} символов</p>
              </Field>
              <Field label="Описание" text={v.description}>
                <p className="whitespace-pre-wrap text-sm text-ink-200">{v.description}</p>
              </Field>
              <Field label="Теги" text={v.tags.join(", ")}>
                <div className="flex flex-wrap gap-1.5">
                  {v.tags.map((t) => (
                    <span key={t} className="rounded-full bg-ink-700 px-2 py-0.5 text-xs text-ink-100">{t}</span>
                  ))}
                </div>
              </Field>
              <Field label="Текст на превью" text={v.thumbnail_text}>
                <p className="text-sm font-bold text-white">{v.thumbnail_text}</p>
              </Field>
              <Field label="Промпт превью" text={v.thumbnail_prompt}>
                <p className="rounded-md bg-ink-900 p-2 font-mono text-xs text-ink-200">{v.thumbnail_prompt}</p>
              </Field>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
