import type { Metadata } from "next";
import { Sidebar } from "@/components/Sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: "ErAi Studio",
  description: "Производство faceless YouTube-видео",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="flex h-full overflow-hidden">
        <Sidebar />
        <main className="h-full flex-1 overflow-y-auto">{children}</main>
      </body>
    </html>
  );
}
