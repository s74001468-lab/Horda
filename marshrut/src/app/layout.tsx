import type { Metadata, Viewport } from "next";
// Шрифт с кириллицей лежит в npm-пакете: сборка не ходит во внешние сети
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "Маршрут: от задачи бизнеса до проверенного исполнителя",
  description:
    "Опишите задачу своими словами: площадка посчитает экономический эффект, соберёт ТЗ на одну страницу и покажет трёх исполнителей, прошедших проверку надёжности",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
