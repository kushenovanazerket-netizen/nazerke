// YouTube Data API v3. Базовый URL можно переопределить для тестов (YOUTUBE_BASE_URL).
// Квота по умолчанию: 100 вызовов search.list в день; videos.list и channels.list считаются отдельно.
const BASE = () => process.env.YOUTUBE_BASE_URL || "https://www.googleapis.com";

export type FoundVideo = {
  id: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnail: string;
  publishedAt: Date;
  seconds: number;
  views: number;
  subscribers: number | null;
};

async function get<T>(resource: string, params: Record<string, string>): Promise<T> {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  if (!key) throw new Error("YOUTUBE_API_KEY не задан в .env.local");
  const res = await fetch(`${BASE()}/youtube/v3/${resource}?${new URLSearchParams(params)}`, {
    headers: { "X-Goog-Api-Key": key },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    throw new Error("Нет ответа от YouTube. Проверьте интернет");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason: string = data.error?.errors?.[0]?.reason ?? "";
    if (/quota|rateLimit/i.test(reason)) throw new Error("Дневной лимит YouTube API исчерпан, он обновится завтра");
    if (/API key not valid/i.test(data.error?.message ?? "")) throw new Error("Неверный YOUTUBE_API_KEY");
    if (reason === "accessNotConfigured") throw new Error("Включите YouTube Data API v3 в Google Cloud Console");
    throw new Error(`YouTube ${res.status}: ${String(data.error?.message ?? "ошибка").slice(0, 300)}`);
  }
  return data as T;
}

/** PT1H2M3S → секунды */
export function parseIsoDuration(s: string) {
  const m = s.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const [d, h, min, sec] = m.slice(1).map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + sec;
}

/** id самых просматриваемых видео по запросу, опубликованных после указанной даты. */
export async function searchVideoIds(
  q: string,
  o: { publishedAfter: Date; region: string; language: string; duration: string },
) {
  const data = await get<{ items?: { id?: { videoId?: string } }[] }>("search", {
    part: "id",
    type: "video",
    order: "viewCount",
    maxResults: "50",
    q,
    publishedAfter: o.publishedAfter.toISOString().replace(/\.\d+Z$/, "Z"),
    regionCode: o.region,
    relevanceLanguage: o.language,
    videoDuration: o.duration,
  });
  return (data.items ?? []).flatMap((i) => (i.id?.videoId ? [i.id.videoId] : []));
}

function chunk<T>(list: T[], size: number) {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

type VideoItem = {
  id: string;
  snippet: {
    title: string;
    channelId: string;
    channelTitle: string;
    publishedAt: string;
    liveBroadcastContent?: string;
    thumbnails?: Record<string, { url: string }>;
  };
  statistics?: { viewCount?: string };
  contentDetails?: { duration?: string };
};
type ChannelItem = { id: string; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } };

/** Статистика видео и число подписчиков их каналов. Прямые эфиры пропускаются. */
export async function fetchVideos(ids: string[]): Promise<FoundVideo[]> {
  const videos: VideoItem[] = [];
  for (const part of chunk(ids, 50)) {
    const data = await get<{ items?: VideoItem[] }>("videos", { part: "snippet,statistics,contentDetails", id: part.join(",") });
    videos.push(...(data.items ?? []).filter((v) => (v.snippet.liveBroadcastContent ?? "none") === "none"));
  }
  const subs = new Map<string, number>();
  for (const part of chunk([...new Set(videos.map((v) => v.snippet.channelId))], 50)) {
    const data = await get<{ items?: ChannelItem[] }>("channels", { part: "statistics", id: part.join(","), maxResults: "50" });
    for (const c of data.items ?? []) {
      if (!c.statistics?.hiddenSubscriberCount) subs.set(c.id, Number(c.statistics?.subscriberCount ?? 0));
    }
  }
  return videos.map((v) => ({
    id: v.id,
    title: v.snippet.title,
    channelId: v.snippet.channelId,
    channelTitle: v.snippet.channelTitle,
    thumbnail: (v.snippet.thumbnails?.medium ?? v.snippet.thumbnails?.default)?.url ?? "",
    publishedAt: new Date(v.snippet.publishedAt),
    seconds: parseIsoDuration(v.contentDetails?.duration ?? ""),
    views: Number(v.statistics?.viewCount ?? 0),
    subscribers: subs.get(v.snippet.channelId) ?? null,
  }));
}
