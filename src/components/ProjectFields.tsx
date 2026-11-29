"use client";

import { useState } from "react";
import { Smartphone, Monitor } from "lucide-react";

type Defaults = {
  name?: string;
  format?: string;
  language?: string;
  targetSeconds?: number;
  style?: string;
  topic?: string;
};

export function ProjectFields({ defaults = {} }: { defaults?: Defaults }) {
  const [format, setFormat] = useState(defaults.format === "shorts" ? "shorts" : "long");
  const initial = defaults.targetSeconds;
  const [shortsSeconds, setShortsSeconds] = useState(
    format === "shorts" && initial ? initial : 45,
  );
  const [longMinutes, setLongMinutes] = useState(
    format === "long" && initial ? Math.round((initial / 60) * 10) / 10 : 10,
  );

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
            { v: "long", t: "Длинное видео", d: "5–15 мин · 1920×1080", I: Monitor },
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
          <select id="language" name="language" className="field" defaultValue={defaults.language ?? "RU"}>
            <option value="RU">Русский (RU)</option>
            <option value="KZ">Қазақша (KZ)</option>
            <option value="EN">English (EN)</option>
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
            <input id="minutes" name="minutes" type="number" min={1} max={60} step={0.5} className="field"
              value={longMinutes} onChange={(e) => setLongMinutes(Number(e.target.value))} />
          </div>
        )}
      </div>

      <div>
        <label className="label" htmlFor="style">Стиль</label>
        <input id="style" name="style" className="field" placeholder="Документальный, мистика, лёгкий юмор…" defaultValue={defaults.style} />
      </div>

      <div>
        <label className="label" htmlFor="topic">Тема / идея</label>
        <textarea id="topic" name="topic" rows={3} className="field resize-y" placeholder="О чём будет видео" defaultValue={defaults.topic} />
      </div>
    </div>
  );
}
