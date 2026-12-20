import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
export const metadata: Metadata = { title: { default: "Kinetix", template: "%s | Kinetix" }, description: "Freelancers and AI agents build your project. A person approves every delivery." };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value;
  return <html lang="en" className={`${sans.variable} ${mono.variable} ${theme === "dark" || theme === "light" ? theme : ""}`}><body>{children}</body></html>;
}
