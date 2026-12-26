// ElevenLabs: озвучка сцены. Базовый URL можно переопределить для тестов (ELEVENLABS_BASE_URL).
const BASE = () => process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io";

export type Voice = { voice_id: string; name: string; category?: string; preview_url?: string; labels?: Record<string, string> };

function key() {
  const k = process.env.ELEVENLABS_API_KEY?.trim();
  if (!k) throw new Error("ELEVENLABS_API_KEY не задан в .env.local");
  return k;
}

async function errorText(res: Response) {
  const body = await res.text().catch(() => "");
  try {
    const j = JSON.parse(body);
    const d = j.detail;
    return typeof d === "string" ? d : (d?.message ?? body.slice(0, 300));
  } catch {
    return body.slice(0, 300);
  }
}

export async function listVoices(): Promise<Voice[]> {
  const res = await fetch(`${BASE()}/v1/voices`, { headers: { "xi-api-key": key() }, cache: "no-store" });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await errorText(res)}`);
  const data = (await res.json()) as { voices?: Voice[] };
  return data.voices ?? [];
}

export async function textToSpeech(text: string, voiceId: string, modelId: string): Promise<ArrayBuffer> {
  const url = `${BASE()}/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: modelId }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await errorText(res)}`);
  return res.arrayBuffer();
}
