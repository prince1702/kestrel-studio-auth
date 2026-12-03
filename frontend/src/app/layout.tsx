import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kestrel AI — Autonomous Surfing & Browser Automation",
  description:
    "Kestrel AI foundation workspace built with Next.js, TypeScript, Tailwind CSS, shadcn/ui, FastAPI, and MongoDB Atlas.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
