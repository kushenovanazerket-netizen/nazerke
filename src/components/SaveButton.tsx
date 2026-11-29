"use client";

import { useFormStatus } from "react-dom";

export function SaveButton({ children = "Сохранить" }: { children?: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary" disabled={pending}>
      {pending ? "Сохраняю…" : children}
    </button>
  );
}
