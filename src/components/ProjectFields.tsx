"use client";

import { useState } from "react";
import { Smartphone, Monitor } from "lucide-react";
import { DEFAULT_CHARACTERS, DEFAULT_PRESET, STYLE_PRESETS } from "@/lib/presets";

type Defaults = {
  name?: string;
  format?: string;
  language?: string;
  targetSeconds?: number;
  style?: string;
  topic?: string;
  character?: string;
  visualStyle?: string;
};

/** isNew: форма создания — подставляем заготовку канала (Survival story, Ер и Ай). */
export function ProjectFields({ defaults = {}, isNew = false }: { defaults?: Defaults; isNew?: boolean }) {
  const [format, setFormat] = useState(defaults.format === "shorts" ? "shorts" : "long");
  const initial = defaults.targetSeconds;
  const [shortsSeconds, setShortsSeconds] = useState(
    format === "shorts" && initial ? initial : 45,
  );
  const [longMinutes, setLongMinutes] = useState(
    format === "long" && initial ? Math.round((initial / 60) * 10) / 10 : 15,
  );

  const [style, setStyle] = useState(isNew ? DEFAULT_PRESET.style : (defaults.style ?? ""));
  const [visualStyle, setVisualStyle] = useState(isNew ? DEFAULT_PRESET.visualStyle : (defaults.visualStyle ?? ""));

  return (
    <div className="grid gap-4">
      <div>
        <label className="label" htmlFor="name">Название проекта</label>
        <input id="name" name="name" className="field" placeholder="Например: Тайны Великой степи" defaultValue={defaults.name} required />
      </div>

      <div>
        <span className="label">Формат</span>
        <input type="hidden" name="format" value={format} />
        <div className="grid grid-cols-2 gap-2">
          {[
            { v: "long", t: "Длинное видео", d: "5–20 мин · 1920×1080", I: Monitor },
            { v: "shorts", t: "Shorts", d: "до 60 сек · 1080×1920", I: Smartphone },
          ].map(({ v, t, d, I }) => (
            <button
              key={v}
              type="button"
              onClick={() => setFormat(v)}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                format === v ? "border-accent bg-accent/10" : "border-ink-600 bg-ink-900 hover:border-ink-500"
              }`}
            >
              <I size={18} className={format === v ? "text-accent" : "text-ink-300"} />
              <span>
                <span className="block text-sm font-medium text-white">{t}</span>
                <span className="block text-xs text-ink-300">{d}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="language">Язык</label>
          <select id="language" name="language" className="field" defaultValue={defaults.language ?? "EN"}>
            <option value="EN">English (EN)</option>
            <option value="RU">Русский (RU)</option>
            <option value="KZ">Қазақша (KZ)</option>
          </select>
        </div>
        {format === "shorts" ? (
          <div>
            <label className="label" htmlFor="seconds">Длительность, сек</label>
            <input id="seconds" name="seconds" type="number" min={5} max={180} className="field"
              value={shortsSeconds} onChange={(e) => setShortsSeconds(Number(e.target.value))} />
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="minutes">Длительность, мин</label>
            <input id="minutes" name="minutes" type="number" min={1} max={30} step={0.5} className="field"
              value={longMinutes} onChange={(e) => setLongMinutes(Number(e.target.value))} />
          </div>
        )}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label className="label mb-0" htmlFor="style">Стиль сценария</label>
          <div className="flex gap-1.5">
            {STYLE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="rounded-full border border-ink-600 px-2.5 py-0.5 text-[11px] text-ink-200 hover:border-accent hover:text-white"
                onClick={() => {
                  setStyle(p.style);
                  setVisualStyle(p.visualStyle);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <textarea id="style" name="style" rows={2} className="field resize-y" placeholder="Жанр, тон, подача. Можно выбрать заготовку справа"
          value={style} onChange={(e) => setStyle(e.target.value)} />
      </div>

      <div>
        <label className="label" htmlFor="visualStyle">Визуальный стиль картинок</label>
        <textarea id="visualStyle" name="visualStyle" rows={2} className="field resize-y" placeholder="simple flat 2D cartoon, thick outlines…"
          value={visualStyle} onChange={(e) => setVisualStyle(e.target.value)} />
      </div>

      <div>
        <label className="label" htmlFor="character">Персонажи канала</label>
        <textarea id="character" name="character" rows={4} className="field resize-y"
          defaultValue={isNew ? DEFAULT_CHARACTERS : defaults.character}
          placeholder="На английском: имя и внешность каждого героя" />
        <p className="mt-1 text-xs text-ink-300">Добавляются в промпт картинок, чтобы герои всегда выглядели одинаково.</p>
      </div>

      <div>
        <label className="label" htmlFor="topic">Тема / идея</label>
        <textarea id="topic" name="topic" rows={3} className="field resize-y" placeholder="О чём будет видео" defaultValue={defaults.topic} />
      </div>
    </div>
  );
}
