// Telegram Bot API. Базовый URL можно переопределить для тестов (TELEGRAM_BASE_URL).
import { openAsBlob } from "node:fs";

const BASE = () => process.env.TELEGRAM_BASE_URL || "https://api.telegram.org";

type ApiResponse<T> = { ok: boolean; result?: T; description?: string };
type Chat = { id: number; title?: string; username?: string; type: string };
type Message = { message_id: number; chat: Chat };

function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN не задан в .env.local");
  return t;
}

const HINTS: [RegExp, string][] = [
  [/unauthorized|^not found$/i, "неверный токен бота, проверьте TELEGRAM_BOT_TOKEN"],
  [/chat not found/i, "канал не найден. Проверьте адрес и добавьте бота в канал"],
  [/not a member|kicked|need administrator|not enough rights|CHAT_ADMIN_REQUIRED|member list is inaccessible/i, "сделайте бота администратором канала с правом публикации"],
];

async function call<T>(method: string, body: Record<string, unknown> | FormData, timeoutMs = 30_000): Promise<T> {
  const url = `${BASE()}/bot${token()}/${method}`;
  const form = body instanceof FormData;
  let data: ApiResponse<T>;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: form ? undefined : { "Content-Type": "application/json" },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    data = (await res.json()) as ApiResponse<T>;
  } catch {
    // Текст исходной ошибки не показываем: в адресе запроса есть токен.
    throw new Error(`Нет ответа от Telegram (${method}). Проверьте интернет`);
  }
  if (!data.ok || data.result === undefined) {
    const description = data.description ?? "неизвестная ошибка";
    const hint = HINTS.find(([re]) => re.test(description))?.[1];
    throw new Error(`Telegram: ${hint ?? description}`);
  }
  return data.result;
}

/** Приводит ссылку t.me/name, name или @name к виду @name; числовой id оставляет как есть. */
export function normalizeChat(raw: string) {
  const s = raw.trim().replace(/^(https?:\/\/)?(t|telegram)\.me\//i, "").replace(/\/.*$/, "");
  if (!s || /^-?\d+$/.test(s) || s.startsWith("@")) return s;
  return `@${s}`;
}

function messageUrl(m: Message) {
  if (m.chat.username) return `https://t.me/${m.chat.username}/${m.message_id}`;
  const id = String(m.chat.id);
  return id.startsWith("-100") ? `https://t.me/c/${id.slice(4)}/${m.message_id}` : null;
}

/** Проверяет токен, канал и право публикации, ничего не отправляя. */
export async function checkChannel(chat: string) {
  const me = await call<{ id: number; username: string }>("getMe", {});
  const info = await call<Chat>("getChat", { chat_id: chat });
  const member = await call<{ status: string; can_post_messages?: boolean }>("getChatMember", { chat_id: chat, user_id: me.id });
  const canPost =
    member.status === "creator" ||
    (member.status === "administrator" && (info.type !== "channel" || member.can_post_messages === true));
  if (!canPost) throw new Error(`Бот @${me.username} найден, но не может публиковать. Сделайте его администратором канала`);
  return `Подключено: «${info.title ?? chat}», бот @${me.username}`;
}

export async function sendMessage(chat: string, html: string) {
  return messageUrl(
    await call<Message>("sendMessage", { chat_id: chat, text: html, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
  );
}

export async function sendVideo(
  chat: string,
  file: string,
  opts: { caption: string; width: number; height: number; seconds: number },
) {
  const form = new FormData();
  form.set("chat_id", chat);
  if (opts.caption) form.set("caption", opts.caption);
  form.set("width", String(opts.width));
  form.set("height", String(opts.height));
  form.set("duration", String(Math.round(opts.seconds)));
  form.set("supports_streaming", "true");
  form.set("video", await openAsBlob(file, { type: "video/mp4" }), "video.mp4");
  return messageUrl(await call<Message>("sendVideo", form, 30 * 60_000));
}
