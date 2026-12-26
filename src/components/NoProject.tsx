import Link from "next/link";
import { FolderOpen } from "lucide-react";

export function NoProject() {
  return (
    <div className="panel mx-auto mt-16 max-w-md p-8 text-center">
      <FolderOpen className="mx-auto mb-3 text-ink-300" size={32} />
      <h2 className="text-lg font-semibold text-white">Проект не открыт</h2>
      <p className="mt-1 text-sm text-ink-300">Создайте новый проект или откройте существующий на главной.</p>
      <Link href="/" className="btn-primary mt-5">
        На главную
      </Link>
    </div>
  );
}
