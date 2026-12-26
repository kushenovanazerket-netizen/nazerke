"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { sendToTelegram } from "@/app/queue/actions";
import { CAPTION_LIMIT } from "@/lib/format";
import type { JobView } from "./QueuePanel";

export type TelegramInfo = {
  ready: boolean;
  chat: string;
  caption: string;
  hasFinal: boolean;
  sentAt: string | null;
  sentUrl: string | null;
};

export function TelegramSection({
  info,
  job,
  rendering,
  reload,
}: {
  info: TelegramInfo;
  job?: JobView;
  rendering: boolean;
  reload: () => Promise<void>;
}) {
  const router = useRouter();
  const [caption, setCaption] = useState(info.caption);
  const [pending, start] = useTransition();
  const sending = job?.status === "pending" || job?.status === "running";
  const status = job?.status;

  useEffect(() => {
    if (status === "done") router.refresh();
  }, [status, router]);

  return (
    <div className="panel grid gap-4 p-5">
      <div className="flex items-center gap-2">
        <Send size={18} className="text-accent" />
        <h2 className="font-semibold text-white">Отправить в Telegram</h2>
        {info.chat && <span className="text-xs text-ink-300">{info.chat}</span>}
      </div>
      {!info.ready ? (
        <p className="text-sm text-amber-300">
          Канал не подключён: <Link href="/settings" className="underline">откройте «Настройки»</Link>.
        </p>
      ) : (
        <>
          <label>
            <span className="label">
              Подпись к видео ({caption.length}/{CAPTION_LIMIT})
            </span>
            <textarea className="field" rows={5} maxLength={CAPTION_LIMIT} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className="btn-primary"
              disabled={pending || sending || rendering || !info.hasFinal}
              onClick={() =>
                start(async () => {
                  await sendToTelegram(caption);
                  await reload();
                })
              }
            >
              {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {sending ? `Отправка… ${job?.progress ?? 0}%` : info.sentAt ? "Отправить ещё раз" : "Отправить в канал"}
            </button>
            {!info.hasFinal && <span className="text-sm text-ink-300">Сначала соберите видео.</span>}
            {job?.status === "error" && <span className="text-sm text-red-300">{job.error}</span>}
            {info.sentAt && !sending && (
              <span className="text-sm text-emerald-300">
                Отправлено {new Date(info.sentAt).toLocaleString("ru-RU")}{" "}
                {info.sentUrl && (
                  <a href={info.sentUrl} target="_blank" rel="noreferrer" className="underline">
                    открыть пост
                  </a>
                )}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-300">
            Бот может отправить не больше 50 МБ. Большое видео приложение само сожмёт для Telegram, оригинал останется без изменений.
          </p>
        </>
      )}
    </div>
  );
}
