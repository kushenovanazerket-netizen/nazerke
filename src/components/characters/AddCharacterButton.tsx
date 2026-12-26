"use client";

import { useTransition } from "react";
import { Plus } from "lucide-react";
import { addCharacter } from "@/app/characters/actions";

export function AddCharacterButton() {
  const [pending, start] = useTransition();
  return (
    <button className="btn-ghost" disabled={pending} onClick={() => start(async () => void (await addCharacter()))}>
      <Plus size={15} /> Добавить героя
    </button>
  );
}
