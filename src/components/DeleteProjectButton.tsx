"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

export function DeleteProjectButton({ action }: { action: () => Promise<void> }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" className="btn-danger" onClick={() => setArmed(true)}>
        <Trash2 size={15} /> Удалить проект
      </button>
    );
  }
  return (
    <form action={action} className="flex items-center gap-2">
      <span className="text-sm text-red-300">Удалить вместе с файлами?</span>
      <button className="btn-danger">Да, удалить</button>
      <button type="button" className="btn-ghost" onClick={() => setArmed(false)}>Отмена</button>
    </form>
  );
}
