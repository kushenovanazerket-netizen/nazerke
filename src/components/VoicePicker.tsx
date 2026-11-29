"use client";

import { useRef, useState } from "react";
import { Play, Square } from "lucide-react";

type Voice = { voice_id: string; name: string; category?: string; preview_url?: string; labels?: Record<string, string> };

export function VoicePicker({ voices, current }: { voices: Voice[]; current: string }) {
  const [value, setValue] = useState(current);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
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
    <div className="flex gap-2">
      <select
        name="elevenVoice"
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
