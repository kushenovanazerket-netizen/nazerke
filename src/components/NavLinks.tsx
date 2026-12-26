"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FolderOpen,
  Sparkles,
  Clapperboard,
  GanttChart,
  Palette,
  ListChecks,
  Settings,
  TrendingUp,
  Users,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/project", label: "Проект", icon: FolderOpen },
  { href: "/trends", label: "Тренды", icon: TrendingUp },
  { href: "/writer", label: "AI-сценарист", icon: Sparkles },
  { href: "/characters", label: "Персонажи", icon: Users },
  { href: "/scenes", label: "Сцены", icon: Clapperboard },
  { href: "/timeline", label: "Таймлайн", icon: GanttChart },
  { href: "/design", label: "Оформление", icon: Palette },
  { href: "/queue", label: "Очередь", icon: ListChecks },
  { href: "/settings", label: "Настройки", icon: Settings },
] as const;

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 px-2">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
              active
                ? "bg-accent/15 font-medium text-white ring-1 ring-accent/40"
                : "text-ink-200 hover:bg-ink-800 hover:text-white"
            }`}
          >
            <Icon size={17} className={active ? "text-accent" : "text-ink-300"} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
