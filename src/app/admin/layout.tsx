import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** These pages are an empty shell. The Worker checks Cloudflare Access before serving them or their data. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
