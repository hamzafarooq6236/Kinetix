import { SiteHeader } from "@/components/site";
import { currentAccount } from "@/lib/session";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh"><SiteHeader signedIn={!!(await currentAccount())} /><main id="main" className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">{children}</main></div>;
}
