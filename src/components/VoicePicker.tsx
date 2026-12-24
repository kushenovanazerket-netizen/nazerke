"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";

type Voice = { voice_id: string; name: string; category?: string; preview_url?: string; labels?: Record<string, string> };

export function VoicePicker({ voices, current }: { voices: Voice[]; current: string }) {
  const [value, setValue] = useState(current);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const [resets, setResets] = useState(0);

  // После сохранения React сбрасывает форму, и список показывал бы пустой голос. Рисуем его заново.
  useEffect(() => {
    const form = root.current?.closest("form");
    const onReset = () => setTimeout(() => setResets((n) => n + 1), 0);
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, []);

  const selected = voices.find((v) => v.voice_id === value);

  function toggle() {
    if (!selected?.preview_url) return;
    if (playing) {
      audio.current?.pause();
      setPlaying(false);
      return;
    }
    audio.current?.pause();
    audio.current = new Audio(selected.preview_url);
    audio.current.onended = () => setPlaying(false);
    void audio.current.play();
    setPlaying(true);
  }

  return (
    <div ref={root} className="flex gap-2">
      <input type="hidden" name="elevenVoice" value={selected ? `${selected.voice_id}|${selected.name}` : ""} />
      <select
        key={resets}
        aria-label="Голос"
        className="field"
        value={selected ? `${selected.voice_id}|${selected.name}` : ""}
        onChange={(e) => {
          setValue(e.target.value.split("|")[0]);
          audio.current?.pause();
          setPlaying(false);
        }}
      >
        <option value="">— выберите голос —</option>
        {voices.map((v) => {
          const tags = [v.labels?.gender, v.labels?.accent, v.labels?.age].filter(Boolean).join(", ");
          return (
            <option key={v.voice_id} value={`${v.voice_id}|${v.name}`}>
              {v.name}
              {tags ? ` · ${tags}` : ""}
              {v.category ? ` (${v.category})` : ""}
            </option>
          );
        })}
      </select>
      <button type="button" className="btn-ghost px-3" disabled={!selected?.preview_url} onClick={toggle} title="Прослушать">
        {playing ? <Square size={15} /> : <Play size={15} />}
      </button>
    </div>
  );
}
