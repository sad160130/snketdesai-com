import type { Metadata } from "next";
import { AiToolkit } from "@/components/kit/AiToolkit";
import { ToolPage } from "@/components/kit/ToolPage";
import { site } from "@/config/site";
import {
  diffPath,
  extractPath,
  kitCanonical,
  kitDescription,
  kitPath,
  kitTitle,
  mediaPostColumn,
} from "@/config/ai-search-kit";

const pageTitle = `${kitTitle} | ${site.name}`;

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

export default function AiSearchMeasurementKitPage() {
  return (
    <ToolPage
      title={kitTitle}
      canonical={kitCanonical}
      description={kitDescription}
      eyebrow="Free tool"
      subtitle="Check crawler access, compare a competitor, or read the text an AI bot can actually cite."
      related={[
        { href: diffPath, label: "Open the competitor diff" },
        { href: extractPath, label: "Open the passage grader" },
      ]}
      mailtoSubject="AI Crawler and Citability Checker"
    >
      <AiToolkit
        initialMode="audit"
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
