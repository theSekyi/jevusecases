import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy — jevusecases",
  description: "What jevusecases records about visitors, and what it does not.",
  alternates: { canonical: "/privacy" },
};

const CONTACT_EMAIL = "privacy@jevusecases.com";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bp-mono text-[11px] tracking-widest text-bp-secondary">{title}</h2>
      <div className="flex flex-col gap-3 text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="flex flex-1 justify-center bg-bp-bg px-6 py-16 font-bp-sans text-bp-ink">
      <div className="flex w-full max-w-xl flex-col gap-10">
        <div className="flex flex-col gap-2">
          <span className="font-bp-mono text-[11px] tracking-widest text-bp-accent">PRIVACY</span>
          <h1 className="text-3xl font-bold">What this site records about you</h1>
          <p className="text-sm text-bp-secondary">
            Short version: it counts visits and which links people click. It does not keep your IP address in its database, and it does not track you
            on other sites.
          </p>
        </div>

        <Section title="WHAT IT RECORDS">
          <p>For each page you open, the site records:</p>
          <ul className="list-disc pl-5">
            <li>the page you opened, if it is one of the site&apos;s own pages</li>
            <li>your country, when the hosting platform can work it out from your IP address</li>
            <li>the time</li>
            <li>
              the website that linked you here, by its hostname only (for example x.com), and a short tag such as
              ?ref=newsletter if the link had one
            </li>
            <li>a one-way hash of your IP address, when one can be made</li>
          </ul>
          <p>
            The site also counts clicks on some links and buttons: opening a project or its worked example, following
            a project&apos;s source, announcement or author link, Post on X, Copy link, Copy install command, the Submit a project buttons, and
            the site&apos;s repository link in the footer. For each click it records which of those it was, the time, the
            page you were on (only if it is one of the site&apos;s own pages), the same one-way hash of your IP address,
            and where the link leads, as a hostname only, for example github.com. For a project&apos;s own links it also
            records which project. It does not record what you typed or the full address you went to. A click is not
            recorded at all when no hash can be made.
          </p>
          <p>
            The home page shows the country and page of recent visits to everyone for about three minutes. It never
            shows a hash.
          </p>
        </Section>

        <Section title="WHAT IT DOES NOT RECORD">
          <p>
            It does not keep your IP address, your name, or your browser or device details in its database. It does not
            follow you to other sites. It uses no advertising and no third-party analytics.
          </p>
          <p>
            Your IP address is used while your request is handled. The hosting platform, Cloudflare, receives it with every
            request. The site also holds it in server memory for a short time to limit abuse, and it is not written to
            the database.
          </p>
        </Section>

        <Section title="THE HASH">
          <p>
            The hash is made from your IP address and a secret key that only the site owner has. Without that key it
            cannot be turned back into your IP address. With the key, and your IP address, the owner could check that a
            record is yours. The same IP address always gives the same hash, so the site can tell that one visitor came
            back. For IPv6, the hash covers your network prefix, not your exact address.
          </p>
          <p>Because of this, the hash still counts as personal data, and this page treats it that way.</p>
        </Section>

        <Section title="WHY">
          <p>
            To count unique and returning visitors, to show country totals, and to see which links are followed, all to the site owner. The legal basis is the
            owner&apos;s legitimate interest in knowing how the site is used.
          </p>
        </Section>

        <Section title="COOKIES">
          <p>The site does not set cookies for visitors. Only the site owner&apos;s sign-in uses one.</p>
        </Section>

        <Section title="SUBMISSIONS">
          <p>
            When you submit a project, what you type (name, description, category, link and optional X handle) is sent
            to a public pull request on GitHub. Anyone can read it there. After it is merged it is part of the
            repository history, and it cannot be fully erased. Do not put anything in it that you want to keep private.
          </p>
        </Section>

        <Section title="WHO HANDLES THE DATA">
          <p>
            Cloudflare hosts the site, works out your country, and stores the visit and click records. GitHub holds submissions.
            The site moved to Cloudflare in October 2026. Its earlier database provider, Neon, still holds a copy of the
            records made before then, until that copy is deleted.
            Emails to the address below pass through Cloudflare&apos;s email forwarding and the owner&apos;s email provider. Cloudflare, Neon and GitHub are based in the United States. Visit records are kept until they are deleted. There is no
            automatic deletion yet.
          </p>
        </Section>

        <Section title="YOUR RIGHTS AND QUESTIONS">
          <p>
            You can ask to see, correct or delete data about you, and you can object to it being used. If you are in the
            UK, you can also complain to the Information Commissioner&apos;s Office.
          </p>
          <p>
            To ask a question or make a request, email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-bp-accent">
              {CONTACT_EMAIL}
            </a>
            . To find your visit records, the owner needs the IP address you used when you visited, so include it in the email.
          </p>
        </Section>
      </div>
    </main>
  );
}
