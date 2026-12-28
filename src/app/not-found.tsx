import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: `Page not found · ${SITE_NAME}` };

export default function NotFound() {
  return (
    <main className="flex flex-1 justify-center bg-bp-bg px-6 py-24 font-bp-sans text-bp-ink">
      <div className="flex w-full max-w-6xl flex-col items-start gap-5">
        <h1 className="text-4xl font-semibold tracking-tight">This page doesn&apos;t exist</h1>
        <p className="max-w-[52ch] text-base leading-relaxed text-bp-secondary">
          The link may be mistyped, or the project may have been removed.
        </p>
        <Link href="/" className="font-semibold text-bp-accent underline underline-offset-4">
          Browse all projects
        </Link>
      </div>
    </main>
  );
}
