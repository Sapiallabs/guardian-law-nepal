import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Guardian Learning Hub",
    template: "%s | Guardian Learning Hub",
  },
  description:
    "Guardian Learning Hub is a professional legal reference workspace for structured Nepalese legislation.",
  applicationName: "Guardian Learning Hub",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground antialiased">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
