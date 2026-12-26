import { CheckCircle2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { apiKeyStatus, checkFfmpeg } from "@/lib/system";
import { MUSIC_DIR, PROJECTS_DIR } from "@/lib/paths";
import { ELEVEN_MODELS, FAL_MODELS, getSettings } from "@/lib/settings";
import { listVoices, type Voice } from "@/lib/jobs/elevenlabs";
import { VoicePicker } from "@/components/VoicePicker";
import { TelegramForm } from "@/components/TelegramForm";
import { SaveButton } from "@/components/SaveButton";
import { saveGenerationSettings } from "./actions";

export const dynamic = "force-dynamic";

function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`flex items-center gap-2 text-sm ${ok ? "text-emerald-300" : "text-amber-300"}`}>
      {ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
      {children}
    </span>
  );
}

export default async function SettingsPage() {
  const [ffmpeg, keys, settings] = [await checkFfmpeg(), apiKeyStatus(), await getSettings()];
  const hasEleven = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  let voices: Voice[] = [];
  let voicesError: string | null = null;
  if (hasEleven) {
    try {
      voices = await listVoices();
    } catch (e) {
      voicesError = e instanceof Error ? e.message : "Не удалось загрузить голоса";
    }
  }
  const knownVoice = voices.some((v) => v.voice_id === settings.elevenVoiceId);

  return (
    <>
      <PageHeader title="Настройки" subtitle="Ключи API, ffmpeg и папки" />
      <div className="grid max-w-3xl gap-5 p-8">
        <section className="panel p-5">
          <h2 className="mb-3 font-semibold text-white">Ключи API</h2>
          <p className="mb-4 text-sm text-ink-300">
            Ключи хранятся только в файле <code className="text-ink-100">.env.local</code> в корне приложения
            (шаблон — <code className="text-ink-100">.env.example</code>). После изменения перезапустите{" "}
            <code className="text-ink-100">npm run dev</code>.
          </p>
          <ul className="divide-y divide-ink-700">
            {keys.map((k) => (
              <li key={k.name} className="flex items-center justify-between py-2.5">
                <code className="text-sm text-ink-100">{k.name}</code>
                <Status ok={k.set}>{k.set ? "задан" : "не задан"}</Status>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-5">
          <h2 className="mb-3 font-semibold text-white">ffmpeg</h2>
          {ffmpeg.installed ? (
            <Status ok>Установлен, версия {ffmpeg.version}</Status>
          ) : (
            <div className="grid gap-3">
              <Status ok={false}>ffmpeg не найден в PATH — он нужен для рендера (этап 5)</Status>
              <div className="rounded-lg bg-ink-900 p-3 text-sm text-ink-200">
                <div><b className="text-white">Windows:</b> <code>winget install Gyan.FFmpeg</code></div>
                <div><b className="text-white">macOS:</b> <code>brew install ffmpeg</code></div>
                <div><b className="text-white">Linux:</b> <code>sudo apt install ffmpeg</code></div>
                <div className="mt-1 text-xs text-ink-300">После установки перезапустите терминал и приложение.</div>
              </div>
            </div>
          )}
        </section>

        <form key={`${settings.elevenVoiceId}:${settings.elevenModel}:${settings.falModel}`} action={saveGenerationSettings} className="panel grid gap-4 p-5">
          <h2 className="font-semibold text-white">Генерация</h2>
          <div>
            <span className="label">Голос ElevenLabs</span>
            {!hasEleven ? (
              <p className="text-sm text-amber-300">Добавьте ELEVENLABS_API_KEY, чтобы выбрать голос из списка.</p>
            ) : voicesError ? (
              <p className="text-sm text-red-300">{voicesError}</p>
            ) : (
              <VoicePicker voices={voices} current={settings.elevenVoiceId} />
            )}
            <input
              name="elevenVoiceManual"
              className="field mt-2"
              placeholder="или вставьте voice_id вручную"
              defaultValue={settings.elevenVoiceId && !knownVoice ? settings.elevenVoiceId : ""}
            />
            <p className="mt-1 text-xs text-ink-300">
              Сейчас: {settings.elevenVoiceId ? `${settings.elevenVoiceName || "без названия"} (${settings.elevenVoiceId})` : "не выбран"}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">Модель ElevenLabs</span>
              <select name="elevenModel" className="field" defaultValue={settings.elevenModel}>
                {ELEVEN_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Модель картинок fal.ai</span>
              <select name="falModel" className="field" defaultValue={settings.falModel}>
                {FAL_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <SaveButton />
          </div>
        </form>

        <TelegramForm chat={settings.telegramChat} hasToken={Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim())} />

        <section className="panel p-5">
          <h2 className="mb-3 font-semibold text-white">Папки</h2>
          <dl className="grid gap-2 text-sm">
            <div><dt className="label">Проекты</dt><dd><code className="break-all text-ink-200">{PROJECTS_DIR}</code></dd></div>
            <div><dt className="label">Фоновая музыка (mp3)</dt><dd><code className="break-all text-ink-200">{MUSIC_DIR}</code></dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
