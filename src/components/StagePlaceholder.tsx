import { Hammer } from "lucide-react";

export function StagePlaceholder({ stage, children }: { stage: number; children: React.ReactNode }) {
  return (
    <div className="panel mx-auto mt-10 max-w-xl p-8 text-center">
      <Hammer className="mx-auto mb-3 text-ink-300" size={28} />
      <div className="text-xs font-medium uppercase tracking-wider text-accent">Этап {stage}</div>
      <p className="mt-2 text-sm text-ink-200">{children}</p>
    </div>
  );
}
