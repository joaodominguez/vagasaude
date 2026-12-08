import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { FavoritesClient } from "./favorites-client";

export const metadata: Metadata = {
  title: "Saved jobs",
  description: "The healthcare jobs you saved to look at later.",
  robots: { index: false, follow: false },
};

export default function SavedJobsPage() {
  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <p className="section-kicker">Your favourites</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em]">
              Saved jobs
            </h1>
            <p className="mt-2 text-sm text-muted">
              The jobs you save will appear here. They are stored only in your browser.
            </p>
          </div>
        </section>
        <div className="page-container py-10">
          <FavoritesClient />
        </div>
      </main>
      <Footer />
    </>
  );
}
