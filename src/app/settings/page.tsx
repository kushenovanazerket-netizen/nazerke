import { CheckCircle2, XCircle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { apiKeyStatus, checkFfmpeg } from "@/lib/system";
import { MUSIC_DIR, PROJECTS_DIR } from "@/lib/paths";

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
  const [ffmpeg, keys] = [await checkFfmpeg(), apiKeyStatus()];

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

        <section className="panel p-5">
          <h2 className="mb-3 font-semibold text-white">Голос ElevenLabs</h2>
          <p className="text-sm text-ink-300">Выбор голоса появится на этапе 4.</p>
        </section>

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
