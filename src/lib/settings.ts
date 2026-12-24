import { db } from "./db";
import { DEFAULT_VIDEO_MODEL } from "./video-models";

export const SETTING_DEFAULTS = {
  elevenVoiceId: "",
  elevenVoiceName: "",
  elevenModel: "eleven_multilingual_v2",
  falModel: "fal-ai/flux/dev",
  // id из video-models.ts
  videoModel: DEFAULT_VIDEO_MODEL as string,
  // служебное: Er и Ai уже добавлены в «Персонажи»
  heroesSeeded: "",
  // "auto" — случайный трек из /music, "none" — без музыки, иначе имя файла
  renderMusic: "auto",
  musicVolume: "0.25",
  // "auto" — субтитры только для Shorts, "on", "off"
  subtitles: "auto",
  // место субтитров в Shorts: "low" — ниже лиц, "top" — вверху, "center" — посередине кадра
  subtitlePosition: "low",
  // @username канала или числовой id (-100…)
  telegramChat: "",
  // поисковые запросы для «Трендов», по одному на строку
  trendQueries: "survival story animated\nsurviving extreme cold\nhow to survive 100 days",
  trendRegion: "US",
  trendLanguage: "en",
  // "any" | "short" | "medium" | "long"
  trendDuration: "medium",
  // искать видео не старше N дней
  trendDays: "7",
  trendMinViews: "10000",
  // проверять каждые N часов, "0" — только вручную
  trendInterval: "6",
  // "on" — присылать новые находки в Telegram-канал
  trendNotify: "off",
  // служебное: когда и чем закончилась последняя проверка
  trendLastRun: "",
  trendLastError: "",
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type Settings = Record<SettingKey, string>;

export const ELEVEN_MODELS = [
  { id: "eleven_multilingual_v2", label: "Multilingual v2 — лучшее качество" },
  { id: "eleven_turbo_v2_5", label: "Turbo v2.5 — быстрее и дешевле" },
  { id: "eleven_flash_v2_5", label: "Flash v2.5 — самый быстрый" },
];

export const FAL_MODELS = [
  { id: "fal-ai/flux/dev", label: "FLUX.1 [dev] — баланс цены и качества" },
  { id: "fal-ai/flux/schnell", label: "FLUX.1 [schnell] — быстро и дёшево" },
  { id: "fal-ai/flux-pro/v1.1", label: "FLUX1.1 [pro] — лучшее качество" },
];

export async function getSettings(): Promise<Settings> {
  const rows = await db.setting.findMany();
  const out: Settings = { ...SETTING_DEFAULTS };
  for (const r of rows) if (r.key in out) out[r.key as SettingKey] = r.value;
  return out;
}

export async function setSettings(values: Partial<Settings>) {
  await db.$transaction(
    Object.entries(values).map(([key, value]) =>
      db.setting.upsert({ where: { key }, create: { key, value: value ?? "" }, update: { value: value ?? "" } }),
    ),
  );
}
