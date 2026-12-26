// fal.ai: загрузка картинки, которую потом использует модель. Адрес можно переопределить для тестов (FAL_REST_URL).
import { readFile } from "node:fs/promises";

const REST = () => process.env.FAL_REST_URL || "https://rest.fal.ai";

/** Понятный текст ошибки из ответа fal.ai. */
export async function falError(res: Response) {
  const body = await res.text().catch(() => "");
  if (/exhausted balance|insufficient|top up/i.test(body)) return "На балансе fal.ai закончились деньги, пополните его на fal.ai/dashboard/billing";
  return `fal.ai ${res.status}: ${body.slice(0, 300)}`;
}

/** Загружает JPEG и возвращает его адрес. */
export async function uploadImage(file: string) {
  const key = process.env.FAL_KEY?.trim();
  if (!key) throw new Error("FAL_KEY не задан в .env.local");
  const init = await fetch(`${REST()}/storage/upload/initiate?storage_type=fal-cdn-v3`, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ content_type: "image/jpeg", file_name: "scene.jpg" }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!init.ok) throw new Error(await falError(init));
  const { upload_url, file_url } = (await init.json()) as { upload_url: string; file_url: string };
  const put = await fetch(upload_url, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: new Uint8Array(await readFile(file)),
    signal: AbortSignal.timeout(120_000),
  });
  if (!put.ok) throw new Error(`Не удалось загрузить картинку на fal.ai (${put.status})`);
  return file_url;
}
