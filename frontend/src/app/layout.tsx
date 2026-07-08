import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Taxonomy validator",
  description: "Validate scraped category JSON dumps",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
