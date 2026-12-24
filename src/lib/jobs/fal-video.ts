// fal.ai: картинка → видео через очередь fal. Адреса можно переопределить для тестов.
import { falError, uploadImage } from "./fal-upload";

const QUEUE = () => process.env.FAL_QUEUE_URL || "https://queue.fal.run";

/** Ошибка, после которой нельзя повторять автоматически: повтор — это новая оплата. */
export class NoRetryError extends Error {}

export type VideoRequest = { statusUrl: string; responseUrl: string };

function headers() {
  const k = process.env.FAL_KEY?.trim();
  if (!k) throw new NoRetryError("FAL_KEY не задан в .env.local");
  return { Authorization: `Key ${k}`, "Content-Type": "application/json" };
}

/** Отправляет платный запрос на анимацию картинки. */
export async function submitVideo(o: { endpoint: string; resolution: string; image: string; prompt: string; seconds: number }): Promise<VideoRequest> {
  const image_url = await uploadImage(o.image);
  const res = await fetch(`${QUEUE()}/${o.endpoint}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ prompt: o.prompt, image_url, duration: o.seconds, resolution: o.resolution, generate_audio: false }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(await falError(res));
  const data = (await res.json()) as { status_url?: string; response_url?: string };
  if (!data.status_url || !data.response_url) throw new Error("fal.ai не вернул номер задачи");
  return { statusUrl: data.status_url, responseUrl: data.response_url };
}

/** Ждёт готовности и скачивает видео. Сбои связи не страшны: запрос уже оплачен и его можно спросить снова. */
export async function waitForVideo(req: VideoRequest, onWait: (elapsedMs: number) => Promise<void>) {
  const started = Date.now();
  for (;;) {
    if (Date.now() - started > 20 * 60_000) throw new Error("fal.ai слишком долго делает видео");
    const status = await fetch(req.statusUrl, { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(30_000) })
      .then(async (r) => (r.ok ? ((await r.json()) as { status: string; error?: string }) : null))
      .catch(() => null);
    if (status?.status === "COMPLETED") {
      if (status.error) throw new NoRetryError(`fal.ai не смог оживить сцену: ${String(status.error).slice(0, 300)}`);
      break;
    }
    await onWait(Date.now() - started);
    await new Promise((r) => setTimeout(r, 3000));
  }
  const res = await fetch(req.responseUrl, { headers: headers(), cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!res.ok) {
    const message = await falError(res);
    throw res.status < 500 ? new NoRetryError(message) : new Error(message);
  }
  const url = ((await res.json()) as { video?: { url?: string } }).video?.url;
  if (!url) throw new NoRetryError("fal.ai не вернул видео");
  const file = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!file.ok) throw new Error(`Не удалось скачать видео (${file.status})`);
  return file.arrayBuffer();
}
