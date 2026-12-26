import { HERO_MODEL } from "@/lib/cast";
import { falError, uploadImage } from "./fal-upload";

// fal.ai: генерация картинки (Flux). Базовый URL можно переопределить для тестов (FAL_BASE_URL).
const BASE = () => process.env.FAL_BASE_URL || "https://fal.run";

export function generateImage(model: string, prompt: string, width: number, height: number) {
  return request(model, {
    prompt,
    image_size: { width, height },
    num_images: 1,
    output_format: "jpeg",
    enable_safety_checker: true,
  });
}

/** Рисует сцену, сохраняя внешность героев с образцов. Порядок files совпадает с «Figure 1, 2…» в промпте. */
export async function generateWithHeroes(prompt: string, files: string[], shorts: boolean) {
  const image_urls = await Promise.all(files.map(uploadImage));
  return request(HERO_MODEL, {
    prompt,
    image_urls,
    // минимальный размер модели — 2560×1440, потом картинка уменьшается до кадра
    image_size: shorts ? { width: 1440, height: 2560 } : { width: 2560, height: 1440 },
    num_images: 1,
    enable_safety_checker: true,
  });
}

async function request(model: string, input: Record<string, unknown>) {
  const k = process.env.FAL_KEY?.trim();
  if (!k) throw new Error("FAL_KEY не задан в .env.local");
  const res = await fetch(`${BASE()}/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await falError(res));
  }
  const data = (await res.json()) as { images?: { url: string }[] };
  const url = data.images?.[0]?.url;
  if (!url) throw new Error("fal.ai не вернул картинку");
  const img = await fetch(url);
  if (!img.ok) throw new Error(`Не удалось скачать картинку (${img.status})`);
  return img.arrayBuffer();
}
