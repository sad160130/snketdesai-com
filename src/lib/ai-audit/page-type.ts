import type { PageTypeId, PageTypeReport } from "@/lib/ai-audit/types";

export const ARTICLE_SCHEMA_TYPES = new Set([
  "Article",
  "NewsArticle",
  "BlogPosting",
  "TechArticle",
  "Report",
  "ScholarlyArticle",
  "LiveBlogPosting",
  "SocialMediaPosting",
  "AdvertiserContentArticle",
  "AnalysisNewsArticle",
  "AskPublicNewsArticle",
  "BackgroundNewsArticle",
  "OpinionNewsArticle",
  "ReportageNewsArticle",
  "ReviewNewsArticle",
  "SatiricalArticle",
]);

const HOMEPAGE_ENTITY_TYPES = new Set([
  "Organization",
  "Corporation",
  "NGO",
  "GovernmentOrganization",
  "EducationalOrganization",
  "NewsMediaOrganization",
  "OnlineBusiness",
  "Person",
  "LocalBusiness",
  "Store",
  "Restaurant",
  "Hotel",
  "LodgingBusiness",
  "MedicalBusiness",
  "ProfessionalService",
  "FinancialService",
  "AutomotiveBusiness",
  "RealEstateAgent",
  "Dentist",
  "LegalService",
  "TravelAgency",
  "FoodEstablishment",
  "HealthAndBeautyBusiness",
  "HomeAndConstructionBusiness",
  "EntertainmentBusiness",
]);

export const GENERAL_PAGE_SCHEMA_TYPES = new Set([
  "WebPage",
  "AboutPage",
  "ContactPage",
  "CollectionPage",
  "ItemPage",
  "CheckoutPage",
  "FAQPage",
  "QAPage",
  "HowTo",
  "Product",
  "ProductGroup",
  "SoftwareApplication",
  "WebApplication",
  "MobileApplication",
  "Service",
  "Offer",
  "Course",
  "Event",
  "Recipe",
  "JobPosting",
  "VideoObject",
  "Dataset",
  "ProfilePage",
  "Organization",
  "Person",
  "LocalBusiness",
]);

const PAGE_TYPE_LABELS: Record<PageTypeId, string> = {
  homepage: "Homepage",
  article: "Article / Blog Post",
  other: "Other / General Landing or Tool Page",
};

const ARTICLE_PATH_ROOTS = new Set([
  "blog",
  "article",
  "articles",
  "news",
  "post",
  "posts",
  "insights",
  "stories",
  "story",
]);

const LISTING_SEGMENTS = new Set([
  "page",
  "category",
  "categories",
  "tag",
  "tags",
  "author",
  "authors",
  "feed",
  "archive",
  "archives",
]);

export function pageTypeLabel(id: PageTypeId): string {
  return PAGE_TYPE_LABELS[id];
}

export function isArticleSchemaType(type: string): boolean {
  return ARTICLE_SCHEMA_TYPES.has(type);
}

export function isHomepageEntityType(type: string): boolean {
  if (HOMEPAGE_ENTITY_TYPES.has(type)) return true;
  return /(?:Business|Organization|Store|Agency)$/.test(type);
}

export function isGeneralPageSchemaType(type: string): boolean {
  return GENERAL_PAGE_SCHEMA_TYPES.has(type) || isHomepageEntityType(type);
}

function pathnameOf(url: string): string {
  try {
    const trimmed = new URL(url).pathname.replace(/\/+$/, "");
    return trimmed === "" ? "/" : trimmed;
  } catch {
    return "/";
  }
}

export function isHomepagePath(url: string): boolean {
  const path = pathnameOf(url).toLowerCase();
  return (
    path === "/" ||
    path === "/index.html" ||
    path === "/index.htm" ||
    path === "/index.php" ||
    path === "/home" ||
    path === "/default.aspx"
  );
}

function looksLikeArticlePath(url: string): boolean {
  const parts = pathnameOf(url)
    .toLowerCase()
    .split("/")
    .filter(Boolean);
  if (parts.length === 0) return false;
  if (parts.length >= 3 && /^\d{4}$/.test(parts[0] ?? "") && /^\d{1,2}$/.test(parts[1] ?? "")) {
    return true;
  }
  if (!ARTICLE_PATH_ROOTS.has(parts[0] ?? "") || parts.length < 2) return false;
  if (parts.some((part) => LISTING_SEGMENTS.has(part))) return false;
  return true;
}

export type PageTypeSignals = {
  url: string;
  ogType: string | null;
  jsonLdTypes: string[];
  articlePresent: boolean;
  hasDateSignal: boolean;
};

export function detectPageType(signals: PageTypeSignals): PageTypeReport {
  if (isHomepagePath(signals.url)) {
    return {
      id: "homepage",
      label: PAGE_TYPE_LABELS.homepage,
      reason: "The URL path is the site root, so this audit treats the page as a homepage.",
    };
  }

  const ogType = (signals.ogType ?? "").trim().toLowerCase();
  if (ogType === "article") {
    return {
      id: "article",
      label: PAGE_TYPE_LABELS.article,
      reason: "Open Graph og:type is article.",
    };
  }

  const articleTypes = signals.jsonLdTypes.filter((type) => isArticleSchemaType(type));
  if (articleTypes.length > 0) {
    return {
      id: "article",
      label: PAGE_TYPE_LABELS.article,
      reason: `JSON-LD includes ${articleTypes.join(", ")}.`,
    };
  }

  if (looksLikeArticlePath(signals.url)) {
    return {
      id: "article",
      label: PAGE_TYPE_LABELS.article,
      reason: "The URL path looks like a blog post or article.",
    };
  }

  if (signals.articlePresent && signals.hasDateSignal) {
    return {
      id: "article",
      label: PAGE_TYPE_LABELS.article,
      reason: "The HTML has an article element and a publish or modified date.",
    };
  }

  return {
    id: "other",
    label: PAGE_TYPE_LABELS.other,
    reason: "The URL is not a homepage, and article signals such as og:type, Article JSON-LD, or a dated article path were not found.",
  };
}

export function schemaChecksFor(pageType: PageTypeReport): string {
  if (pageType.id === "homepage") {
    return "Schema checks look for Organization, Person, LocalBusiness, or WebSite with publisher signals. Article schema and a publish date are not required.";
  }
  if (pageType.id === "article") {
    return "Schema checks look for Article, BlogPosting, or NewsArticle, plus a visible or structured publish date.";
  }
  return "Schema checks look for a page type such as WebPage, Product, SoftwareApplication, or FAQPage. Article schema and a publish date are not required.";
}
