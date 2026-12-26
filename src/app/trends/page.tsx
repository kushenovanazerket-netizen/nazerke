import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { SaveButton } from "@/components/SaveButton";
import { CheckNowButton } from "@/components/trends/CheckNowButton";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { MAX_QUERIES, trendWhere } from "@/lib/trends";
import { saveTrendSettings } from "./actions";

export const dynamic = "force-dynamic";

const num = (n: number) => Math.round(n).toLocaleString("ru-RU");

export default async function TrendsPage() {
  const s = await getSettings();
  const hasKey = Boolean(process.env.YOUTUBE_API_KEY?.trim());
  const hasTelegram = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && s.telegramChat);
  const videos = await db.trendVideo.findMany({ where: trendWhere(s), orderBy: { viewsPerHour: "desc" }, take: 30 });

  return (
    <>
      <PageHeader
        title="Тренды"
        subtitle={s.trendLastRun ? `Последняя проверка: ${new Date(s.trendLastRun).toLocaleString("ru-RU")}` : "Быстрорастущие видео на YouTube по вашей теме"}
        actions={<CheckNowButton disabled={!hasKey} />}
      />
      <div className="grid gap-5 p-8">
        {!hasKey && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            YOUTUBE_API_KEY не задан в .env.local. Бесплатный ключ создаётся в Google Cloud Console: включите «YouTube Data API v3» и создайте API key.
          </div>
        )}
        {s.trendLastError && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            Последняя проверка не удалась: {s.trendLastError}
          </div>
        )}

        <form action={saveTrendSettings} key={JSON.stringify(s)} className="panel grid gap-4 p-5">
          <h2 className="font-semibold text-white">За чем следить</h2>
          <label>
            <span className="label">Поисковые запросы, по одному на строку (до {MAX_QUERIES})</span>
            <textarea name="trendQueries" rows={4} className="field" defaultValue={s.trendQueries} />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label>
              <span className="label">Страна (код)</span>
              <input name="trendRegion" maxLength={2} className="field" defaultValue={s.trendRegion} />
            </label>
            <label>
              <span className="label">Язык (код)</span>
              <input name="trendLanguage" maxLength={2} className="field" defaultValue={s.trendLanguage} />
            </label>
            <label>
              <span className="label">Длина видео</span>
              <select name="trendDuration" className="field" defaultValue={s.trendDuration}>
                <option value="medium">4–20 минут</option>
                <option value="long">Больше 20 минут</option>
                <option value="short">Меньше 4 минут (Shorts)</option>
                <option value="any">Любая</option>
              </select>
            </label>
            <label>
              <span className="label">Опубликовано</span>
              <select name="trendDays" className="field" defaultValue={s.trendDays}>
                <option value="2">за 2 дня</option>
                <option value="7">за 7 дней</option>
                <option value="14">за 14 дней</option>
                <option value="30">за 30 дней</option>
              </select>
            </label>
            <label>
              <span className="label">Минимум просмотров</span>
              <input name="trendMinViews" type="number" min={0} className="field" defaultValue={s.trendMinViews} />
            </label>
            <label>
              <span className="label">Проверять</span>
              <select name="trendInterval" className="field" defaultValue={s.trendInterval}>
                <option value="0">только вручную</option>
                <option value="6">каждые 6 часов</option>
                <option value="12">каждые 12 часов</option>
                <option value="24">раз в день</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-200">
            <input type="checkbox" name="trendNotify" defaultChecked={s.trendNotify === "on"} className="accent-accent" />
            Присылать новые находки в Telegram-канал (до 5 за проверку)
          </label>
          {!hasTelegram && (
            <p className="text-xs text-amber-300">
              Telegram ещё не подключён: <Link href="/settings" className="underline">откройте «Настройки»</Link>.
            </p>
          )}
          <p className="text-xs text-ink-300">Автоматическая проверка работает, пока запущено приложение.</p>
          <div>
            <SaveButton />
          </div>
        </form>

        {videos.length === 0 ? (
          <div className="panel p-10 text-center text-sm text-ink-300">
            {s.trendLastRun ? "По этим условиям ничего не найдено. Попробуйте снизить минимум просмотров." : "Нажмите «Проверить сейчас»."}
          </div>
        ) : (
          <ul className="panel divide-y divide-ink-700">
            {videos.map((v) => (
              <li key={v.id} className="flex items-center gap-4 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumbnail} alt="" className="aspect-video w-36 shrink-0 rounded-md bg-ink-900 object-cover" />
                <div className="min-w-0 flex-1">
                  <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-medium text-white hover:text-accent">
                    {v.title}
                  </a>
                  <div className="mt-1 truncate text-xs text-ink-300">
                    {v.channelTitle} · {v.subscribers === null ? "подписчики скрыты" : `${num(v.subscribers)} подписчиков`} · {formatDuration(v.seconds)} ·{" "}
                    {v.publishedAt.toLocaleDateString("ru-RU")}
                    {v.notifiedAt && " · отправлено в Telegram"}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs text-ink-300">
                  <div className="text-base font-semibold text-white tabular-nums">{num(v.viewsPerHour)}/час</div>
                  <div className="tabular-nums">{num(v.views)} просмотров</div>
                  {v.subscribers !== null && v.subscribers > 0 && v.views > v.subscribers && (
                    <div className="text-emerald-300">×{(v.views / v.subscribers).toFixed(1)} к подписчикам</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
