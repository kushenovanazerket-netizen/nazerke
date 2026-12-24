"use server";

import { revalidatePath } from "next/cache";
import { checkChannel, normalizeChat } from "@/lib/telegram";
import { ELEVEN_MODELS, FAL_MODELS, setSettings } from "@/lib/settings";

export type TelegramCheck = { ok: boolean; message: string };

/** Сохраняет канал и проверяет бота. В канал ничего не отправляется. */
export async function saveTelegram(_: TelegramCheck | null, form: FormData): Promise<TelegramCheck> {
  const chat = normalizeChat(String(form.get("telegramChat") ?? ""));
  await setSettings({ telegramChat: chat });
  revalidatePath("/settings");
  revalidatePath("/queue");
  revalidatePath("/trends");
  if (!chat) return { ok: false, message: "Канал не указан" };
  try {
    return { ok: true, message: await checkChannel(chat) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Не удалось проверить канал" };
  }
}

export async function saveGenerationSettings(form: FormData) {
  const voice = String(form.get("elevenVoice") ?? "");
  const [voiceId, ...nameParts] = voice.split("|");
  const elevenModel = String(form.get("elevenModel") ?? "");
  const falModel = String(form.get("falModel") ?? "");
  const manualId = String(form.get("elevenVoiceManual") ?? "").trim();
  // Пустое поле не стирает голос: список мог просто не загрузиться.
  const picked = manualId ? { id: manualId, name: manualId } : { id: voiceId.trim(), name: nameParts.join("|") };
  await setSettings({
    ...(picked.id ? { elevenVoiceId: picked.id, elevenVoiceName: picked.name } : {}),
    ...(ELEVEN_MODELS.some((m) => m.id === elevenModel) ? { elevenModel } : {}),
    ...(FAL_MODELS.some((m) => m.id === falModel) ? { falModel } : {}),
  });
  revalidatePath("/settings");
  revalidatePath("/queue");
}
