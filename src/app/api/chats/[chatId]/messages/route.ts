import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import {
  CLAUDE_MODEL,
  buildUserMessage,
  getClaude,
  scriptOutputConfig,
  systemPrompt,
  type WriterMode,
} from "@/lib/claude";
import { LANGUAGES } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function POST(req: Request, ctx: RouteContext<"/api/chats/[chatId]/messages">) {
  const { chatId } = await ctx.params;
  const chat = await db.chat.findUnique({
    where: { id: chatId },
    include: { project: true, messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!chat) return jsonError("Чат не найден", 404);

  const body = await req.json().catch(() => null);
  const mode: WriterMode = body?.mode === "analysis" ? "analysis" : "script";
  const input = String(body?.input ?? "").trim();
  if (!input) return jsonError("Введите тему, текст референса или правку");
  const language = (LANGUAGES as readonly string[]).includes(body?.language) ? body.language : chat.project.language;
  const secondsRaw = Number(body?.seconds);
  const seconds = Number.isFinite(secondsRaw) && secondsRaw > 0 ? Math.round(secondsRaw) : chat.project.targetSeconds;
  const style = String(body?.style ?? chat.project.style ?? "").trim();

  const client = getClaude();
  if (!client) return jsonError("ANTHROPIC_API_KEY не задан в .env.local — см. «Настройки»");

  // История: только удачные пары сообщений, ответы — обычным текстом
  // (блоки thinking из прошлых ходов не пересылаем).
  const history: Anthropic.Beta.BetaMessageParam[] = chat.messages
    .filter((m) => m.status === "ok")
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.role === "assistant" ? m.text : (m.prompt ?? m.text),
    }));

  const apiText = buildUserMessage(mode, {
    input,
    language,
    seconds,
    style,
    format: chat.project.format,
    character: chat.project.character,
    visualStyle: chat.project.visualStyle,
  });

  const userMsg = await db.chatMessage.create({
    data: { chatId, role: "user", kind: mode, text: input, prompt: apiText, status: "pending" },
  });
  if (chat.messages.length === 0) {
    const title = input.replace(/\s+/g, " ").slice(0, 60);
    await db.chat.update({ where: { id: chatId }, data: { title: title || "Новый чат" } });
  } else {
    await db.chat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
  }

  const stream = client.beta.messages.stream(
    {
      model: CLAUDE_MODEL,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      system: systemPrompt(mode),
      output_config: mode === "script" ? scriptOutputConfig() : { effort: "medium" },
      messages: [...history, { role: "user", content: apiText }],
    },
    { signal: req.signal },
  );

  const encoder = new TextEncoder();
  const body$ = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = "";
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            text += event.delta.text;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") {
          throw new Error("Claude отказался отвечать на этот запрос. Переформулируйте тему.");
        }
        if (final.stop_reason === "max_tokens") {
          throw new Error("Ответ оборвался по лимиту длины. Попробуйте уменьшить длительность.");
        }
        await db.$transaction([
          db.chatMessage.update({ where: { id: userMsg.id }, data: { status: "ok" } }),
          db.chatMessage.create({ data: { chatId, role: "assistant", kind: mode, text, status: "ok" } }),
        ]);
        controller.close();
      } catch (err) {
        const message =
          err instanceof Anthropic.AuthenticationError
            ? "Неверный ANTHROPIC_API_KEY"
            : err instanceof Anthropic.RateLimitError
              ? "Превышен лимит запросов Anthropic, попробуйте через минуту"
              : err instanceof Anthropic.APIError
                ? `Ошибка Claude API: ${err.message}`
                : err instanceof Error
                  ? err.message
                  : "Неизвестная ошибка";
        await db.$transaction([
          db.chatMessage.update({ where: { id: userMsg.id }, data: { status: "error" } }),
          db.chatMessage.create({
            data: { chatId, role: "assistant", kind: mode, text: message, status: "error" },
          }),
        ]).catch(() => {});
        try {
          controller.enqueue(encoder.encode(`\n\n[[ERROR]] ${message}`));
          controller.close();
        } catch {
          /* клиент отключился */
        }
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(body$, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
