// Общие типы и проверки сценария (используются и на сервере, и в браузере).

export type ScriptScene = { text: string; visual_prompt: string; seconds: number };
export type Script = { title: string; hook: string; scenes: ScriptScene[] };

export const HOOK_MAX_SECONDS = 12;

/** JSON Schema для structured outputs Claude. */
export const SCRIPT_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Название видео" },
    hook: { type: "string", description: "Текст хука — дословно совпадает с текстом первой сцены" },
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string", description: "Текст диктора для сцены" },
          visual_prompt: { type: "string", description: "Промпт картинки на английском" },
          seconds: { type: "number", description: "Длительность сцены в секундах" },
        },
        required: ["text", "visual_prompt", "seconds"],
        additionalProperties: false,
      },
    },
  },
  required: ["title", "hook", "scenes"],
  additionalProperties: false,
} as const;

export function parseScript(raw: string): Script | null {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data.title !== "string" || typeof data.hook !== "string" || !Array.isArray(data.scenes)) {
      return null;
    }
    const scenes: ScriptScene[] = data.scenes
      .filter((s: unknown) => s && typeof s === "object")
      .map((s: Record<string, unknown>) => ({
        text: String(s.text ?? ""),
        visual_prompt: String(s.visual_prompt ?? ""),
        seconds: Math.max(0, Number(s.seconds) || 0),
      }));
    return { title: data.title, hook: data.hook, scenes };
  } catch {
    return null;
  }
}

export function scriptStats(script: Script, targetSeconds: number) {
  const total = script.scenes.reduce((sum, s) => sum + s.seconds, 0);
  const hookSeconds = script.scenes[0]?.seconds ?? 0;
  const diff = targetSeconds > 0 ? (total - targetSeconds) / targetSeconds : 0;
  const warnings: string[] = [];
  if (hookSeconds > HOOK_MAX_SECONDS) {
    warnings.push(`Хук длиннее ${HOOK_MAX_SECONDS} сек (${hookSeconds} сек)`);
  }
  if (Math.abs(diff) > 0.1) {
    warnings.push(`Сумма сцен ${Math.round(total)} сек вместо ${targetSeconds} сек`);
  }
  return { total, hookSeconds, warnings };
}
