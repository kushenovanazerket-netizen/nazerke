// fal.ai: генерация картинки (Flux). Базовый URL можно переопределить для тестов (FAL_BASE_URL).
const BASE = () => process.env.FAL_BASE_URL || "https://fal.run";

export async function generateImage(model: string, prompt: string, width: number, height: number) {
  const k = process.env.FAL_KEY?.trim();
  if (!k) throw new Error("FAL_KEY не задан в .env.local");
  const res = await fetch(`${BASE()}/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${k}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      image_size: { width, height },
      num_images: 1,
      output_format: "jpeg",
      enable_safety_checker: true,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`fal.ai ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { images?: { url: string }[] };
  const url = data.images?.[0]?.url;
  if (!url) throw new Error("fal.ai не вернул картинку");
  const img = await fetch(url);
  if (!img.ok) throw new Error(`Не удалось скачать картинку (${img.status})`);
  return img.arrayBuffer();
}
