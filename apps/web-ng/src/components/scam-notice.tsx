import Link from "@/components/site-link";
import { ShieldAlert } from "lucide-react";

/** Anti-scam banner shown on recruitment pages. Every official-looking page that asks for money is a scam. */
export function ScamNotice({ compact = false }: { compact?: boolean }) {
  return (
    <aside className="content-card border-amber-500/50 bg-amber-50 p-4 text-sm leading-6 dark:bg-amber-950/30" aria-label="Scam warning">
      <p className="flex items-start gap-2 font-bold">
        <ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        Never pay to apply for a federal or state job.
      </p>
      <p className="mt-1.5 text-muted">
        Recruitment into the public service is free. Apply only through the link in the body&apos;s official advert, on a
        {" "}.gov.ng, .edu.ng or .org.ng domain that belongs to that body. The Federal Civil Service Commission&apos;s
        domain is <strong>fedcivilservice.gov.ng</strong>; <strong>fcsc.gov.ng</strong> is not the commission.
        {compact ? null : (
          <>
            {" "}
            Read our guide on{" "}
            <Link href="/news/how-federal-health-recruitment-works-nigeria" className="font-semibold text-primary hover:underline">
              how federal health recruitment works
            </Link>
            .
          </>
        )}
      </p>
    </aside>
  );
}
