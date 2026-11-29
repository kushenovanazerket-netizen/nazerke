"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { parseScript } from "@/lib/script";

export async function createChat(projectId: string) {
  // Пустой чат уже есть — открываем его вместо создания ещё одного.
  const empty = await db.chat.findFirst({ where: { projectId, messages: { none: {} } } });
  const chat = empty ?? (await db.chat.create({ data: { projectId } }));
  redirect(`/writer?chat=${chat.id}`);
}

export async function deleteChat(chatId: string) {
  await db.chat.delete({ where: { id: chatId } });
  revalidatePath("/writer");
  redirect("/writer");
}

/** Заменяет сцены проекта сценарием из ответа Claude. */
export async function applyScript(messageId: string): Promise<{ ok: boolean; error?: string; count?: number }> {
  const msg = await db.chatMessage.findUnique({ where: { id: messageId }, include: { chat: true } });
  if (!msg || msg.role !== "assistant" || msg.kind !== "script") return { ok: false, error: "Сообщение не найдено" };
  const script = parseScript(msg.text);
  if (!script || script.scenes.length === 0) return { ok: false, error: "В ответе нет сценария" };
  const projectId = msg.chat.projectId;
  await db.$transaction([
    db.scene.deleteMany({ where: { projectId } }),
    db.scene.createMany({
      data: script.scenes.map((s, i) => ({
        projectId,
        order: i,
        text: s.text,
        visualPrompt: s.visual_prompt,
        seconds: s.seconds,
      })),
    }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, count: script.scenes.length };
}
