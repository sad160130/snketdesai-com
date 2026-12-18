import type { Metadata } from "next";
import { AiToolkit } from "@/components/kit/AiToolkit";
import { ToolPage } from "@/components/kit/ToolPage";
import { site } from "@/config/site";
import { kitCanonical, kitDescription, kitPath, kitTitle, mediaPostColumn, toolModeFromQuery } from "@/config/ai-search-kit";

const pageTitle = `${kitTitle} | ${site.name}`;

type Query = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: { absolute: pageTitle },
  description: kitDescription,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  alternates: { canonical: kitCanonical },
  openGraph: {
    type: "website",
    url: kitCanonical,
    siteName: site.name,
    title: pageTitle,
    description: kitDescription,
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "AI Crawler & Citability Checker by Snket Desai",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: kitDescription,
    creator: "@DesaiSnket1669",
    images: ["/og.png"],
  },
};

export default async function AiSearchMeasurementKitPage({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams;
  const initialMode = toolModeFromQuery(params);

  return (
    <ToolPage
      title={kitTitle}
      canonical={kitCanonical}
      description={kitDescription}
      eyebrow="4 free tools"
      subtitle="Check crawler access, compare a competitor, read the text an AI bot can cite, or open the Looker Studio AI Search and Organic Opportunity Dashboard."
      mailtoSubject="AI Crawler and Citability Checker"
    >
      <AiToolkit
        initialMode={initialMode}
        pagePath={kitPath}
        includeModeParam
        email={site.email}
        columnTitle={mediaPostColumn.title}
        columnHref={mediaPostColumn.href}
        toolUrl={kitCanonical}
      />
    </ToolPage>
  );
}
