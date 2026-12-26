"use client";

import { useActionState } from "react";
import { saveTelegram } from "@/app/settings/actions";

export function TelegramForm({ chat, hasToken }: { chat: string; hasToken: boolean }) {
  const [result, action, pending] = useActionState(saveTelegram, null);
  return (
    <form action={action} className="panel grid gap-4 p-5">
      <h2 className="font-semibold text-white">Telegram-канал</h2>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-200">
        <li>В Telegram откройте @BotFather, отправьте /newbot и получите токен.</li>
        <li>Вставьте токен в .env.local: TELEGRAM_BOT_TOKEN=… и перезапустите приложение.</li>
        <li>Добавьте бота в канал как администратора с правом публикации.</li>
        <li>Впишите адрес канала ниже и нажмите кнопку.</li>
      </ol>
      {!hasToken && <p className="text-sm text-amber-300">TELEGRAM_BOT_TOKEN ещё не задан.</p>}
      <label>
        <span className="label">Адрес канала</span>
        <input key={chat} name="telegramChat" className="field" placeholder="@my_channel или -1001234567890" defaultValue={chat} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Проверяю…" : "Сохранить и проверить"}
        </button>
        {result && !pending && <span className={`text-sm ${result.ok ? "text-emerald-300" : "text-red-300"}`}>{result.message}</span>}
      </div>
    </form>
  );
}
