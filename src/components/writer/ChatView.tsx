"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { FileSearch, Loader2, PenLine, Square, Trash2, User, Sparkles, AlertCircle } from "lucide-react";
import { deleteChat } from "@/app/writer/actions";
import { ScriptCard } from "./ScriptCard";

type Msg = { id: string; role: string; kind: string; text: string; status: string };
type ProjectInfo = {
  language: string;
  targetSeconds: number;
  style: string;
  topic: string;
  format: string;
  scenesCount: number;
};
type Mode = "script" | "analysis";

const ERROR_MARK = "[[ERROR]]";

function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-chat text-sm leading-relaxed text-ink-100">
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  );
}

export function ChatView({
  chatId,
  messages,
  project,
  hasKey,
}: {
  chatId: string;
  messages: Msg[];
  project: ProjectInfo;
  hasKey: boolean;
}) {
  const router = useRouter();
  const [input, setInput] = useState(messages.length === 0 ? project.topic : "");
  const [language, setLanguage] = useState(project.language);
  const [seconds, setSeconds] = useState(project.targetSeconds);
  const [style, setStyle] = useState(project.style);
  const [streaming, setStreaming] = useState<{ mode: Mode; input: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isShorts = project.format === "shorts";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, streaming?.text]);

  async function send(mode: Mode) {
    const text = input.trim();
    if (!text || streaming) return;
    setError(null);
    setStreaming({ mode, input: text, text: "" });
    setInput("");
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await fetch(`/api/chats/${chatId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, input: text, language, seconds, style }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? `Ошибка ${res.status}`);
        setInput(text);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setStreaming({ mode, input: text, text: acc });
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError(e instanceof Error ? e.message : "Ошибка сети");
      }
    } finally {
      abortRef.current = null;
      setStreaming(null);
      router.refresh();
    }
  }

  const streamText = streaming?.text.split(ERROR_MARK)[0] ?? "";

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto grid max-w-3xl gap-5">
          {messages.length === 0 && !streaming && (
            <div className="panel p-5 text-sm text-ink-200">
              <p className="font-medium text-white">Как пользоваться</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-300">
                <li>Опишите тему или вставьте текст чужого сценария как референс и нажмите «Написать сценарий».</li>
                <li>«Разбери референс» покажет, как устроен чужой сценарий: хук, удержание, повороты.</li>
                <li>Дальше можно просить правки: «сделай хук короче», «добавь поворот в середине».</li>
              </ul>
            </div>
          )}

          {messages.map((m) => (
            <MessageItem key={m.id} m={m} targetSeconds={seconds} />
          ))}

          {streaming && (
            <>
              <UserBubble text={streaming.input} kind={streaming.mode} />
              <div className="panel p-4">
                <div className="mb-2 flex items-center gap-2 text-xs text-accent">
                  <Loader2 size={14} className="animate-spin" />
                  {streamText
                    ? streaming.mode === "script"
                      ? "Пишу сценарий…"
                      : "Разбираю референс…"
                    : "Claude думает…"}
                </div>
                {streaming.mode === "script" ? (
                  <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs text-ink-300">
                    {streamText}
                  </pre>
                ) : (
                  <Markdown>{streamText}</Markdown>
                )}
              </div>
            </>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="border-t border-ink-700 bg-ink-900/70 px-8 py-4">
        <div className="mx-auto grid max-w-3xl gap-3">
          {!hasKey && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              <AlertCircle size={15} /> ANTHROPIC_API_KEY не задан в .env.local. Добавьте ключ и перезапустите приложение.
            </div>
          )}
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              <AlertCircle size={15} /> {error}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1">
              <span className="label mb-0">Язык</span>
              <select className="field w-24 py-1.5" value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="RU">RU</option>
                <option value="KZ">KZ</option>
                <option value="EN">EN</option>
              </select>
            </label>
            <label className="grid gap-1">
              <span className="label mb-0">{isShorts ? "Длительность, сек" : "Длительность, мин"}</span>
              <input
                type="number"
                className="field w-32 py-1.5"
                min={isShorts ? 5 : 1}
                step={isShorts ? 1 : 0.5}
                value={isShorts ? seconds : Math.round((seconds / 60) * 10) / 10}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSeconds(isShorts ? v : Math.round(v * 60));
                }}
              />
            </label>
            <label className="grid min-w-48 flex-1 gap-1">
              <span className="label mb-0">Стиль</span>
              <input className="field py-1.5" value={style} onChange={(e) => setStyle(e.target.value)} placeholder="Документальный, мистика…" />
            </label>
            <form action={deleteChat.bind(null, chatId)}>
              <button className="btn-ghost px-2.5 py-1.5" title="Удалить чат">
                <Trash2 size={15} />
              </button>
            </form>
          </div>
          <textarea
            className="field min-h-24 resize-y"
            placeholder="Тема видео, текст референса или правка к сценарию…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send("script");
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            {streaming ? (
              <button className="btn-ghost" onClick={() => abortRef.current?.abort()}>
                <Square size={14} /> Остановить
              </button>
            ) : (
              <>
                <button className="btn-primary" disabled={!input.trim() || !hasKey} onClick={() => send("script")}>
                  <PenLine size={15} /> Написать сценарий
                </button>
                <button className="btn-ghost" disabled={!input.trim() || !hasKey} onClick={() => send("analysis")}>
                  <FileSearch size={15} /> Разбери референс
                </button>
              </>
            )}
            <span className="ml-auto text-xs text-ink-300">Ctrl+Enter — написать сценарий</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function UserBubble({ text, kind, failed }: { text: string; kind: string; failed?: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      <div className={`max-w-[80%] rounded-xl rounded-tr-sm px-4 py-2.5 ${failed ? "bg-ink-800 opacity-70" : "bg-accent/20"}`}>
        <div className="mb-0.5 text-[10px] uppercase tracking-wider text-ink-300">
          {kind === "analysis" ? "Разбор референса" : "Сценарий"}
        </div>
        <p className="whitespace-pre-wrap text-sm text-ink-100">
          {text.length > 600 ? text.slice(0, 600) + "…" : text}
        </p>
      </div>
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink-700">
        <User size={14} className="text-ink-200" />
      </span>
    </div>
  );
}

function MessageItem({ m, targetSeconds }: { m: Msg; targetSeconds: number }) {
  if (m.role === "user") return <UserBubble text={m.text} kind={m.kind} failed={m.status !== "ok"} />;
  if (m.status === "error") {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
        <AlertCircle size={16} className="mt-0.5 shrink-0" /> {m.text}
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent">
        <Sparkles size={14} className="text-white" />
      </span>
      <div className="panel min-w-0 flex-1 p-4">
        {m.kind === "script" ? (
          <ScriptCard messageId={m.id} text={m.text} targetSeconds={targetSeconds} />
        ) : (
          <Markdown>{m.text}</Markdown>
        )}
      </div>
    </div>
  );
}
