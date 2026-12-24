"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { checkNow } from "@/app/trends/actions";

export function CheckNowButton({ disabled }: { disabled: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="flex items-center gap-3">
      {result && <span className={`text-sm ${result.ok ? "text-emerald-300" : "text-red-300"}`}>{result.message}</span>}
      <button className="btn-primary" disabled={disabled || pending} onClick={() => start(async () => setResult(await checkNow()))}>
        {pending ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
        {pending ? "Проверяю…" : "Проверить сейчас"}
      </button>
    </div>
  );
}
