// Запускает фоновую очередь генерации и проверку трендов при старте сервера.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureWorker } = await import("./lib/queue");
    await ensureWorker().catch((e) => console.error("[queue] start failed", e));
    const { startTrendWatcher } = await import("./lib/trends");
    startTrendWatcher();
  }
}
