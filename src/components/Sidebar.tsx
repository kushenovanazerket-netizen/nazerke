import Link from "next/link";
import { Film, Mic, ImageIcon, Clapperboard } from "lucide-react";
import { getCurrentProject } from "@/lib/current-project";
import { NavLinks } from "./NavLinks";

export async function Sidebar() {
  const project = await getCurrentProject();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-ink-700 bg-ink-900">
      <Link href="/" className="flex items-center gap-2.5 px-5 pt-5 pb-4">
        <span className="grid size-8 place-items-center rounded-lg bg-accent text-white shadow-lg shadow-accent/30">
          <Film size={17} />
        </span>
        <span className="text-[15px] font-semibold tracking-tight text-white">ErAi Studio</span>
      </Link>

      <div className="mx-3 mb-3 rounded-lg border border-ink-700 bg-ink-850 px-3 py-2">
        <div className="text-[10px] font-medium uppercase tracking-wider text-ink-300">Текущий проект</div>
        <div className="truncate text-sm text-white" title={project?.name}>
          {project ? project.name : <span className="text-ink-300">не выбран</span>}
        </div>
      </div>

      <NavLinks />

      <div className="mt-auto border-t border-ink-700 px-4 py-4">
        <div className="mb-2 text-[10px] font-medium uppercase tracking-wider text-ink-300">
          Расход по проекту
        </div>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-ink-200">
            <span className="flex items-center gap-2">
              <Mic size={13} className="text-ink-300" /> ElevenLabs
            </span>
            <span className="tabular-nums text-white">
              {project ? project.elevenChars.toLocaleString("ru-RU") : "—"} симв.
            </span>
          </div>
          <div className="flex items-center justify-between text-ink-200">
            <span className="flex items-center gap-2">
              <ImageIcon size={13} className="text-ink-300" /> Картинки
            </span>
            <span className="tabular-nums text-white">{project ? project.imagesCount : "—"} шт.</span>
          </div>
          <div className="flex items-center justify-between text-ink-200">
            <span className="flex items-center gap-2">
              <Clapperboard size={13} className="text-ink-300" /> Оживление
            </span>
            <span className="tabular-nums text-white">{project ? `≈ $${project.videoCost.toFixed(2)}` : "—"}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
