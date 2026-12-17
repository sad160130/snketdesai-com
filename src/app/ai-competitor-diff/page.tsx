import type { Metadata } from "next";
import { AiToolkit } from "@/components/kit/AiToolkit";
import { ToolPage } from "@/components/kit/ToolPage";
import { site } from "@/config/site";
import {
  diffCanonical,
  diffDescription,
  diffPath,
  diffTitle,
  extractPath,
  kitPath,
  mediaPostColumn,
} from "@/config/ai-search-kit";

const pageTitle = `${diffTitle} | ${site.name}`;

export const metadata: Metadata = {
  title: { absolute: pageTitle },
  description: diffDescription,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  alternates: { canonical: diffCanonical },
  openGraph: {
    type: "website",
    url: diffCanonical,
    siteName: site.name,
    title: pageTitle,
    description: diffDescription,
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Competitor AI Citability Diff by Snket Desai",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: diffDescription,
    creator: "@DesaiSnket1669",
    images: ["/og.png"],
  },
};

export default function AiCompetitorDiffPage() {
  return (
    <ToolPage
      title={diffTitle}
      canonical={diffCanonical}
      description={diffDescription}
      eyebrow="Free tool"
      subtitle="Compare your URL with a competitor on crawler access, server-rendered HTML, schema, and citability."
      related={[
        { href: kitPath, label: "Open the single URL audit" },
        { href: extractPath, label: "Open the passage grader" },
      ]}
      mailtoSubject="Competitor AI Citability Diff"
    >
      <AiToolkit
        initialMode="compare"
        pagePath={diffPath}
        includeModeParam={false}
        email={site.email}
        columnTitle={mediaPostColumn.title}
        columnHref={mediaPostColumn.href}
        toolUrl={diffCanonical}
      />
    </ToolPage>
  );
}
