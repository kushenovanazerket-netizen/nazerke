import { db } from "./db";
import { getSettings, setSettings, type Settings } from "./settings";
import { sendMessage } from "./telegram";
import { fetchVideos, searchVideoIds } from "./youtube";

/** Каждый запрос — один вызов search.list из 100 доступных в день. */
export const MAX_QUERIES = 5;
/** Сколько видео присылать в Telegram за одну проверку. */
const NOTIFY_LIMIT = 5;
const DAY = 86_400_000;

const g = globalThis as unknown as { __eraiTrends?: { running: boolean; timer?: ReturnType<typeof setInterval> } };
const state = (g.__eraiTrends ??= { running: false });

export function parseQueries(raw: string) {
  return [...new Set(raw.split("\n").map((q) => q.trim()).filter(Boolean))].slice(0, MAX_QUERIES);
}

/** Условие «подходит под текущие настройки». */
export function trendWhere(s: Settings) {
  return {
    query: { in: parseQueries(s.trendQueries) },
    views: { gte: Number(s.trendMinViews) || 0 },
    publishedAt: { gte: new Date(Date.now() - (Number(s.trendDays) || 7) * DAY) },
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (n: number) => Math.round(n).toLocaleString("ru-RU");

/** Ищет быстрорастущие видео и, если включено, присылает новые в Telegram. */
export async function runTrendCheck(): Promise<{ found: number; sent: number }> {
  if (state.running) throw new Error("Проверка уже идёт");
  state.running = true;
  try {
    const s = await getSettings();
    // Время отмечаем до запросов: при ошибке следующая попытка будет по расписанию, квота не сгорит.
    await setSettings({ trendLastRun: new Date().toISOString(), trendLastError: "" });
    try {
      const found = await collect(s);
      const sent = s.trendNotify === "on" ? await notify(s) : 0;
      return { found, sent };
    } catch (e) {
      await setSettings({ trendLastError: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  } finally {
    state.running = false;
  }
}

async function collect(s: Settings) {
  const queries = parseQueries(s.trendQueries);
  if (!queries.length) throw new Error("Добавьте хотя бы один поисковый запрос");
  const now = new Date();
  const byId = new Map<string, string>();
  for (const q of queries) {
    const ids = await searchVideoIds(q, {
      publishedAfter: new Date(now.getTime() - (Number(s.trendDays) || 7) * DAY),
      region: s.trendRegion,
      language: s.trendLanguage,
      duration: s.trendDuration,
    });
    for (const id of ids) if (!byId.has(id)) byId.set(id, q);
  }
  const videos = await fetchVideos([...byId.keys()]);
  await db.$transaction([
    ...videos.map(({ id, ...v }) => {
      const hours = Math.max(1, (now.getTime() - v.publishedAt.getTime()) / 3_600_000);
      const data = { ...v, viewsPerHour: v.views / hours, query: byId.get(id) ?? "", checkedAt: now };
      return db.trendVideo.upsert({ where: { id }, create: { id, ...data }, update: data });
    }),
    db.trendVideo.deleteMany({ where: { checkedAt: { lt: new Date(now.getTime() - 30 * DAY) } } }),
  ]);
  return videos.filter((v) => v.views >= (Number(s.trendMinViews) || 0)).length;
}

async function notify(s: Settings) {
  if (!s.telegramChat) throw new Error("Telegram-канал не указан, откройте «Настройки»");
  const fresh = await db.trendVideo.findMany({
    where: { ...trendWhere(s), notifiedAt: null },
    orderBy: { viewsPerHour: "desc" },
    take: NOTIFY_LIMIT,
  });
  if (!fresh.length) return 0;
  const lines = fresh.map((v, i) => {
    const ratio = v.subscribers && v.views > v.subscribers ? ` · ×${(v.views / v.subscribers).toFixed(1)} к подписчикам` : "";
    return (
      `${i + 1}. <a href="https://www.youtube.com/watch?v=${v.id}">${esc(v.title)}</a>\n` +
      `${esc(v.channelTitle)} · ${num(v.views)} просмотров · ${num(v.viewsPerHour)} в час${ratio}`
    );
  });
  await sendMessage(s.telegramChat, `🔥 <b>Набирают просмотры на YouTube</b>\n\n${lines.join("\n\n")}`);
  await db.trendVideo.updateMany({ where: { id: { in: fresh.map((v) => v.id) } }, data: { notifiedAt: new Date() } });
  return fresh.length;
}

/** Раз в минуту смотрит, не пора ли проверить тренды. Работает, пока открыто приложение. */
export function startTrendWatcher() {
  if (state.timer) return;
  const check = async () => {
    if (state.running || !process.env.YOUTUBE_API_KEY?.trim()) return;
    const s = await getSettings();
    const hours = Number(s.trendInterval);
    if (!hours) return;
    const last = Date.parse(s.trendLastRun) || 0;
    if (Date.now() - last < hours * 3_600_000) return;
    await runTrendCheck();
  };
  state.timer = setInterval(() => void check().catch((e) => console.error("[trends]", e instanceof Error ? e.message : e)), 60_000);
}
