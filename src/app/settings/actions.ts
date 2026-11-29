"use server";

import { revalidatePath } from "next/cache";
import { ELEVEN_MODELS, FAL_MODELS, setSettings } from "@/lib/settings";

export async function saveGenerationSettings(form: FormData) {
  const voice = String(form.get("elevenVoice") ?? "");
  const [voiceId, ...nameParts] = voice.split("|");
  const elevenModel = String(form.get("elevenModel") ?? "");
  const falModel = String(form.get("falModel") ?? "");
  const manualId = String(form.get("elevenVoiceManual") ?? "").trim();
  await setSettings({
    elevenVoiceId: manualId || voiceId.trim(),
    elevenVoiceName: manualId ? manualId : nameParts.join("|"),
    ...(ELEVEN_MODELS.some((m) => m.id === elevenModel) ? { elevenModel } : {}),
    ...(FAL_MODELS.some((m) => m.id === falModel) ? { falModel } : {}),
  });
  revalidatePath("/settings");
  revalidatePath("/queue");
}
