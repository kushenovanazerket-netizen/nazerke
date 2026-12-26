export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${rest.toString().padStart(2, "0")}`;
}

export const FORMAT_LABELS: Record<string, string> = {
  shorts: "Shorts · 1080×1920",
  long: "Длинное · 1920×1080",
};

/** Место субтитров в Shorts. */
export const SUBTITLE_POSITIONS = [
  { id: "low", label: "Ниже лиц" },
  { id: "top", label: "Вверху" },
  { id: "center", label: "Посередине кадра" },
] as const;

export type SubtitlePosition = (typeof SUBTITLE_POSITIONS)[number]["id"];

export function isSubtitlePosition(v: unknown): v is SubtitlePosition {
  return SUBTITLE_POSITIONS.some((p) => p.id === v);
}

/** Максимальная длина подписи к видео в Telegram. */
export const CAPTION_LIMIT = 1024;

export const LANGUAGES = ["EN", "RU", "KZ"] as const;
