import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="page-container flex min-h-[65vh] flex-col items-center justify-center py-16 text-center">
        <p className="section-kicker">Error 404</p>
        <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.05em]">
          This page is no longer available.
        </h1>
        <p className="mt-3 max-w-md text-muted">
          The job may have closed, or the web address may be wrong.
        </p>
        <Link href="/jobs" className="button button-primary mt-7">
          Browse open jobs
        </Link>
      </main>
      <Footer />
    </>
  );
}
