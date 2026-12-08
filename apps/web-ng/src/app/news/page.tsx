import type { Metadata } from "next";
import { NewsListView } from "@/components/news-list-view";
import { SITE_NAME } from "@/lib/seo";
import {
  listArticles,
  newsPagePath,
  NEWS_PAGE_SIZE,
  newsTotalPages,
} from "@/lib/news";

export const dynamic = "force-static";
export const revalidate = 3600;

const TITLE = "MedJobs Nigeria news and guides";
const DESCRIPTION =
  "Guides, recruitment news, salaries and careers, and job market notes for healthcare professionals in Nigeria.";

export function generateMetadata(): Metadata {
  const hasArticles = listArticles().length > 0;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: {
      canonical: "/news",
      types: { "application/rss+xml": "/news/rss.xml" },
    },
    robots: hasArticles ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      title: `${TITLE} | ${SITE_NAME}`,
      description: DESCRIPTION,
      url: "/news",
      type: "website",
      locale: "en_NG",
    },
  };
}

export default function NewsHubPage() {
  const all = listArticles();
  return (
    <NewsListView
      title={TITLE}
      intro="Practical guides, recruitment news, salaries and career information for people who work, or want to work, in healthcare in Nigeria."
      articles={all.slice(0, NEWS_PAGE_SIZE)}
      activeCategory={null}
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "News" }]}
      pagination={{ page: 1, totalPages: newsTotalPages(all.length), pagePath: newsPagePath }}
      emptyText="No articles have been published yet. In the meantime, browse the latest healthcare jobs."
    />
  );
}
