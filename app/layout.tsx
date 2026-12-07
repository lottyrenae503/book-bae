import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BookBae Studio | Your author's command center",
  description: "A calm, creative workspace for books, stories, poetry, lyrics and every idea in between.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}