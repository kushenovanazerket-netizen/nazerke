// Герои канала: кто есть в сцене и сколько стоит её нарисовать. Используется и на сервере, и в браузере.

/** Утверждённый герой: image — имя файла с образцом внешности. */
export type Hero = { name: string; image: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Герои, чьё имя есть в промпте картинки (с учётом регистра, целым словом). */
export function castFor(prompt: string, heroes: Hero[]) {
  return heroes.filter((h) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(h.name)}(?![\\p{L}\\p{N}])`, "u").test(prompt));
}

/** Отпечаток образцов, по которым нарисована сцена: меняется, когда герою утвердили новый образ. */
export function castKey(cast: Hero[]) {
  return cast.map((h) => h.image).sort().join(",");
}

/** Картинка есть, но нарисована по другому промпту или не по утверждённым образам героев. */
export function isImageOutdated(
  s: { visualPrompt: string; imagePath?: string | null; imagePrompt?: string | null; imageRefs?: string },
  heroes: Hero[],
) {
  if (!s.imagePath || !s.visualPrompt.trim()) return false;
  if (s.imagePrompt != null && s.imagePrompt !== s.visualPrompt) return true;
  const key = castKey(castFor(s.visualPrompt, heroes));
  return key !== "" && s.imageRefs !== key;
}

/** Модель, которая рисует сцену по образцам героев: https://fal.ai/models/fal-ai/bytedance/seedream/v4.5/edit */
export const HERO_MODEL = "fal-ai/bytedance/seedream/v4.5/edit";
const HERO_IMAGE_USD = 0.04;

/** Доллары за мегапиксель у обычных моделей картинок (без образцов). */
const USD_PER_MP: Record<string, number> = {
  "fal-ai/flux/dev": 0.025,
  "fal-ai/flux/schnell": 0.003,
  "fal-ai/flux-pro/v1.1": 0.04,
};

/** Верхняя оценка цены картинки; неполный мегапиксель считаем целым. */
export function fluxCost(model: string, width: number, height: number) {
  return (USD_PER_MP[model] ?? 0.04) * Math.ceil((width * height) / 1_000_000);
}

export function sceneImageCost(prompt: string, heroes: Hero[], falModel: string) {
  return castFor(prompt, heroes).length ? HERO_IMAGE_USD : fluxCost(falModel, 1920, 1080);
}
