import Link from "next/link";
import { MessageSquarePlus, MessagesSquare } from "lucide-react";
import { getCurrentProject } from "@/lib/current-project";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { ChatView } from "@/components/writer/ChatView";
import { createChat } from "./actions";

export const dynamic = "force-dynamic";

export default async function WriterPage({ searchParams }: PageProps<"/writer">) {
  const project = await getCurrentProject();
  if (!project) {
    return (
      <>
        <PageHeader title="AI-сценарист" />
        <NoProject />
      </>
    );
  }

  const { chat: chatParam } = await searchParams;
  const chats = await db.chat.findMany({
    where: { projectId: project.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true },
  });
  const activeId = typeof chatParam === "string" ? chatParam : chats[0]?.id;
  const active = activeId
    ? await db.chat.findFirst({
        where: { id: activeId, projectId: project.id },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      })
    : null;
  const hasKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="AI-сценарист" subtitle={`${project.name} · Claude Sonnet 5.5`} />
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-64 shrink-0 flex-col border-r border-ink-700 bg-ink-900/60">
          <form action={createChat.bind(null, project.id)} className="p-3">
            <button className="btn-primary w-full">
              <MessageSquarePlus size={16} /> Новый чат
            </button>
          </form>
          <div className="px-4 pb-1 text-[10px] font-medium uppercase tracking-wider text-ink-300">История чатов</div>
          <ul className="flex-1 overflow-y-auto px-2 pb-3">
            {chats.length === 0 && <li className="px-2 py-2 text-xs text-ink-300">Чатов пока нет</li>}
            {chats.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/writer?chat=${c.id}`}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm ${
                    c.id === active?.id ? "bg-ink-700 text-white" : "text-ink-200 hover:bg-ink-800"
                  }`}
                >
                  <MessagesSquare size={14} className="shrink-0 text-ink-300" />
                  <span className="truncate">{c.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>

        <section className="min-w-0 flex-1">
          {active ? (
            <ChatView
              key={active.id}
              chatId={active.id}
              hasKey={hasKey}
              project={{
                language: project.language,
                targetSeconds: project.targetSeconds,
                style: project.style,
                topic: project.topic,
                format: project.format,
                scenesCount: project._count.scenes,
              }}
              messages={active.messages.map((m) => ({
                id: m.id,
                role: m.role,
                kind: m.kind,
                text: m.text,
                status: m.status,
              }))}
            />
          ) : (
            <div className="grid h-full place-items-center p-8">
              <form action={createChat.bind(null, project.id)} className="panel max-w-sm p-8 text-center">
                <MessagesSquare className="mx-auto mb-3 text-ink-300" size={30} />
                <p className="text-sm text-ink-200">Начните новый чат: опишите тему или вставьте референс.</p>
                <button className="btn-primary mt-4">Новый чат</button>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
