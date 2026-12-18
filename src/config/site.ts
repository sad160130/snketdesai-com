import { kitHref, kitPath } from "@/config/ai-search-kit";

/**
 * Single source of truth for all site content.
 * Edit this file to change copy, links, and the project grid. No component
 * code needs to be touched.
 */

export type SocialKey = "linkedin" | "x" | "github" | "instagram";

export interface SocialLink {
  /** Stable key, also used to pick the icon. */
  key: SocialKey;
  /** Accessible label, e.g. "LinkedIn". */
  label: string;
  /** Full destination URL. */
  href: string;
}

/** Category / status shown as a tag on each project card. */
export type ProjectTag =
  | "SaaS"
  | "Tool"
  | "Directory"
  | "Local"
  | "Stealth"
  | "Live"
  | "Building";

export interface ProjectCard {
  /** Display name. Use null-friendly copy for unnamed/stealth work. */
  name: string;
  /** One-line description. */
  description: string;
  /** Category / status tag. */
  tag: ProjectTag;
  /**
   * Destination URL. When `null` the card renders as a non-clickable teaser
   * (e.g. the stealth SaaS) with a "Coming soon" badge instead of a link.
   */
  url: string | null;
  /** Optional path to a small logo/favicon in /public. Falls back to a monogram. */
  logo?: string;
}

export interface ResourceItem {
  name: string;
  description: string;
  href: string;
  badge: string;
  cta: string;
}

export interface SiteConfig {
  /** Canonical production URL, no trailing slash. */
  url: string;
  name: string;
  role: string;
  tagline: string;
  /** Path (in /public) to the avatar image. */
  avatar: string;
  /** Contact email address (no "mailto:" prefix). */
  email: string;
  socials: SocialLink[];
  /** Brand names for the Previously strip. Text only, no logos. */
  experience: string[];
  /** Free guides linked from the homepage. */
  resources: ResourceItem[];
  projects: ProjectCard[];
}

export const site: SiteConfig = {
  url: "https://snketdesai.com",
  name: "Snket Desai",
  role: "Senior SEO Manager @ Capital One Shopping",
  tagline:
    "10 years scaling organic traffic for Fortune 500 and crypto media. Now building SEO tools and content sites of my own.",
  avatar: "/avatar.jpg",
  email: "snket@snketdesai.com",

  socials: [
    {
      key: "linkedin",
      label: "LinkedIn",
      href: "https://www.linkedin.com/in/snket-desai/",
    },
    {
      key: "x",
      label: "X",
      href: "https://x.com/DesaiSnket1669",
    },
    {
      key: "github",
      label: "GitHub",
      href: "https://github.com/sad160130",
    },
    {
      key: "instagram",
      label: "Instagram",
      href: "https://www.instagram.com/snket2411/",
    },
    // Email lives in the top-level `email` field (rendered as a mail icon
    // and in the footer), not here.
  ],

  experience: [
    "CoinDesk",
    "Capital One Shopping",
    "The Block",
    "Goldman Sachs",
    "JPMorgan Chase",
    "McAfee",
  ],

  resources: [
    {
      name: "Single URL Audit",
      description: "Check one URL for AI crawler access and whether the HTML is worth citing.",
      href: kitPath,
      badge: "Audit",
      cta: "Open the Free AI Search Tools",
    },
    {
      name: "Competitor Diff",
      description: "Compare your URL with a competitor on access, server-rendered text, and schema.",
      href: kitHref("compare"),
      badge: "Compare",
      cta: "Open the Free AI Search Tools",
    },
    {
      name: "Passage Grader",
      description: "Read the text an AI bot can fetch and grade each section for citability.",
      href: kitHref("extract"),
      badge: "Grade",
      cta: "Open the Free AI Search Tools",
    },
    {
      name: "AI Search & Organic Opportunity Dashboard",
      description:
        "4-page Looker Studio dashboard for AI traffic and conversion value, AIO and zero-click CTR decay, query fan-out, and page opportunities. Runs on Viewer's credentials so your GA4 and Search Console data stays private.",
      href: kitHref("dashboard"),
      badge: "Dashboard",
      cta: "Open the Free AI Search Tools",
    },
  ],

  projects: [
    {
      name: "Interlinkmap",
      description:
        "Automated internal linking SaaS. Matches new posts to existing pages and suggests anchor text + placement.",
      tag: "SaaS",
      url: "TODO",
    },
    {
      name: "WhiteScreen.wiki",
      description:
        "Free, ad-free full-screen color tool: 44 curated shades for focus, less eye strain, and screen testing.",
      tag: "Tool",
      url: "https://whitescreen.wiki/",
    },
    {
      name: "TextFormater.online",
      description:
        "Browser-based text toolkit: 50+ case converters, formatters, and generators, all client-side, no signup.",
      tag: "Tool",
      url: "https://www.textformater.online/",
    },
    {
      name: "Stealth SaaS",
      description:
        "Ad intelligence for niche agencies. Scan any niche + city to surface which local businesses are running Meta & Google ads, and, just as usefully, which aren't. Name + launch coming soon.",
      tag: "Stealth",
      url: null,
    },
    {
      name: "Eat Real Food NYC",
      description: "Curated directory of healthy restaurants in NYC.",
      tag: "Directory",
      url: "https://www.eatrealfoodnyc.com/",
    },
    {
      name: "ConsignmentStores.site",
      description: "National directory of consignment & thrift stores.",
      tag: "Directory",
      url: "TODO",
    },
    {
      name: "junkremovalconcordnc.com",
      description: "Local junk removal lead site.",
      tag: "Local",
      url: "TODO",
    },
  ],
};
