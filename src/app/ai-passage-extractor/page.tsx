import type { Metadata } from "next";
import { AiToolkit } from "@/components/kit/AiToolkit";
import { ToolPage } from "@/components/kit/ToolPage";
import { site } from "@/config/site";
import {
  diffPath,
  extractCanonical,
  extractDescription,
  extractPath,
  extractTitle,
  kitPath,
  mediaPostColumn,
} from "@/config/ai-search-kit";

const pageTitle = `${extractTitle} | ${site.name}`;

export const metadata: Metadata = {
  title: { absolute: pageTitle },
  description: extractDescription,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  alternates: { canonical: extractCanonical },
  openGraph: {
    type: "website",
    url: extractCanonical,
    siteName: site.name,
    title: pageTitle,
    description: extractDescription,
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "AI Bot View and Passage Grader by Snket Desai",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: extractDescription,
    creator: "@DesaiSnket1669",
    images: ["/og.png"],
  },
};

export default function AiPassageExtractorPage() {
  return (
    <ToolPage
      title={extractTitle}
      canonical={extractCanonical}
      description={extractDescription}
      eyebrow="Free tool"
      subtitle="See what an AI bot actually fetches, then grade each section for whether it is ready to cite."
      related={[
        { href: kitPath, label: "Open the crawler check" },
        { href: diffPath, label: "Open the competitor diff" },
      ]}
      mailtoSubject="AI Bot View and Passage Grader"
    >
      <AiToolkit
        initialMode="extract"
        pagePath={extractPath}
        includeModeParam={false}
        email={site.email}
        columnTitle={mediaPostColumn.title}
        columnHref={mediaPostColumn.href}
        toolUrl={extractCanonical}
      />
    </ToolPage>
  );
}
