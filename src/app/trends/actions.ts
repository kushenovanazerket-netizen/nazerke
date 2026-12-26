"use server";

import { revalidatePath } from "next/cache";
import { setSettings } from "@/lib/settings";
import { parseQueries, runTrendCheck } from "@/lib/trends";

function pick(form: FormData, name: string, allowed: string[], fallback: string) {
  const v = String(form.get(name) ?? "");
  return allowed.includes(v) ? v : fallback;
}

export async function saveTrendSettings(form: FormData) {
  const region = String(form.get("trendRegion") ?? "").trim().toUpperCase();
  const language = String(form.get("trendLanguage") ?? "").trim().toLowerCase();
  await setSettings({
    trendQueries: parseQueries(String(form.get("trendQueries") ?? "")).join("\n"),
    trendRegion: /^[A-Z]{2}$/.test(region) ? region : "US",
    trendLanguage: /^[a-z]{2}$/.test(language) ? language : "en",
    trendDuration: pick(form, "trendDuration", ["any", "short", "medium", "long"], "medium"),
    trendDays: pick(form, "trendDays", ["2", "7", "14", "30"], "7"),
    trendMinViews: String(Math.max(0, Math.round(Number(form.get("trendMinViews")) || 0))),
    trendInterval: pick(form, "trendInterval", ["0", "6", "12", "24"], "6"),
    trendNotify: form.get("trendNotify") === "on" ? "on" : "off",
  });
  revalidatePath("/trends");
}

export async function checkNow(): Promise<{ ok: boolean; message: string }> {
  try {
    const { found, sent } = await runTrendCheck();
    return { ok: true, message: `Найдено видео: ${found}${sent ? `, отправлено в Telegram: ${sent}` : ""}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Не удалось проверить тренды" };
  } finally {
    revalidatePath("/trends");
  }
}
