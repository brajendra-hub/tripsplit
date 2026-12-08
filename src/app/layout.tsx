import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";

export const metadata: Metadata = {
  title: "TripSplit — Collaborative Multi-Stop Trip Planner & Expense Settlement",
  description:
    "Plan multi-stop trips together, handle late joiners & partial splits fairly, and settle debts in minimal transfers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans selection:bg-orange-500/20">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
