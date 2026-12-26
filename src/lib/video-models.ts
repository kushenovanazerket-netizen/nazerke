// Модели «картинка → видео» на fal.ai. Цены со страниц моделей (декабрь 2026), доллары за секунду:
// https://fal.ai/models/minimax/h3-max-turbo/image-to-video
// https://fal.ai/models/minimax/h3-max/image-to-video
export const VIDEO_MODELS = [
  { id: "turbo-480", endpoint: "minimax/h3-max-turbo/image-to-video", resolution: "480P", usd: 0.025, label: "H3 Turbo 480p — самая дешёвая, менее чёткая" },
  { id: "turbo-768", endpoint: "minimax/h3-max-turbo/image-to-video", resolution: "768P", usd: 0.04, label: "H3 Turbo 768p — недорого и чётко" },
  { id: "turbo-1080", endpoint: "minimax/h3-max-turbo/image-to-video", resolution: "1080P", usd: 0.08, label: "H3 Turbo 1080p — самая чёткая" },
  { id: "max-768", endpoint: "minimax/h3-max/image-to-video", resolution: "768P", usd: 0.08, label: "H3 Max 768p — лучшее движение" },
] as const;

export const DEFAULT_VIDEO_MODEL = "turbo-768";

export function videoModel(id: string) {
  return VIDEO_MODELS.find((m) => m.id === id) ?? VIDEO_MODELS.find((m) => m.id === DEFAULT_VIDEO_MODEL)!;
}

const MIN_CLIP = 2;
const MAX_CLIP = 15;
/** Готовый клип может быть длиннее заказанного на столько секунд. */
const OVERRUN = 0.7;

/** Сколько секунд заказать для сцены: сама сцена и полсекунды на переход, но не больше 15. */
export function clipSeconds(sceneSeconds: number) {
  return Math.min(MAX_CLIP, Math.max(MIN_CLIP, Math.ceil((sceneSeconds + 0.5) * 10) / 10));
}

/** Верхняя оценка цены одной сцены в долларах. */
export function maxCost(sceneSeconds: number, modelId: string) {
  return (clipSeconds(sceneSeconds) + OVERRUN) * videoModel(modelId).usd;
}

/** Цена для показа, округлена вверх до цента. */
export function formatUsd(usd: number) {
  return `$${(Math.ceil(usd * 100 - 1e-6) / 100).toFixed(2)}`;
}
