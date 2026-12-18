import type { Metadata } from "next";
import { Noto_Sans } from "next/font/google";
import "./globals.css";

const noto = Noto_Sans({ subsets: ["latin"], variable: "--font-noto" });
export const metadata: Metadata = { title: { default: "Kinetix", template: "%s | Kinetix" }, description: "Verified freelance work, from a clear brief to an agreed outcome." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={noto.variable}><body>{children}</body></html>;
}
