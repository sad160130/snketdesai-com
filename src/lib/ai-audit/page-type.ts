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
  product: "Product Page",
  local_business: "Local Business Page",
  reference: "Reference Article",
  scripture: "Scripture or Source Text",
  other: "Other / General Landing or Tool Page",
};

const PRODUCT_SCHEMA_TYPES = new Set(["Product", "ProductGroup", "Offer", "AggregateOffer"]);

const LOCAL_SCHEMA_TYPES = new Set([
  "LocalBusiness",
  "Store",
  "Restaurant",
  "Hotel",
  "LodgingBusiness",
  "MedicalBusiness",
  "ProfessionalService",
  "Dentist",
  "LegalService",
  "RealEstateAgent",
  "TravelAgency",
  "FoodEstablishment",
]);

const REFERENCE_HOSTS = [
  "wikipedia.org",
  "wiktionary.org",
  "britannica.com",
  "stanford.edu",
];

const SCRIPTURE_HOSTS = ["wikisource.org", "biblegateway.com", "sefaria.org", "quran.com"];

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

export function isProductSchemaType(type: string): boolean {
  return PRODUCT_SCHEMA_TYPES.has(type);
}

export function isLocalBusinessSchemaType(type: string): boolean {
  return LOCAL_SCHEMA_TYPES.has(type) || /(?:Business|Store|Restaurant|Hotel)$/.test(type);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function hostMatches(host: string, roots: string[]): boolean {
  return roots.some((root) => host === root || host.endsWith(`.${root}`));
}

export function looksLikeScripture(url: string, title = ""): boolean {
  const host = hostOf(url);
  const path = pathnameOf(url).toLowerCase();
  const hay = `${path} ${title}`.toLowerCase();
  if (hostMatches(host, SCRIPTURE_HOSTS) && /bible|genesis|exodus|quran|torah|gospel|psalm|scripture|king_james|tanakh/.test(hay)) {
    return true;
  }
  return /\/(bible|quran|torah|tanakh|scripture)\b/.test(path);
}

export function looksLikeReference(url: string): boolean {
  return hostMatches(hostOf(url), REFERENCE_HOSTS);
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

  if (looksLikeScripture(signals.url)) {
    return {
      id: "scripture",
      label: PAGE_TYPE_LABELS.scripture,
      reason: "The URL or host looks like a scripture or source-text page.",
    };
  }

  if (looksLikeReference(signals.url)) {
    return {
      id: "reference",
      label: PAGE_TYPE_LABELS.reference,
      reason: "The host is a reference work such as an encyclopedia.",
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

  const productTypes = signals.jsonLdTypes.filter((type) => isProductSchemaType(type));
  if (productTypes.length > 0 || /\/(product|products|shop|item)\b/i.test(pathnameOf(signals.url))) {
    return {
      id: "product",
      label: PAGE_TYPE_LABELS.product,
      reason: productTypes.length
        ? `JSON-LD includes ${productTypes.join(", ")}.`
        : "The URL path looks like a product page.",
    };
  }

  const localTypes = signals.jsonLdTypes.filter((type) => isLocalBusinessSchemaType(type));
  if (localTypes.length > 0) {
    return {
      id: "local_business",
      label: PAGE_TYPE_LABELS.local_business,
      reason: `JSON-LD includes ${localTypes.join(", ")}.`,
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
  if (pageType.id === "product") {
    return "Schema checks look for Product, Offer, or ProductGroup. A publish date is not required.";
  }
  if (pageType.id === "local_business") {
    return "Schema checks look for LocalBusiness or a subtype, plus a name and location. A publish date is not required.";
  }
  if (pageType.id === "reference") {
    return "Schema checks look for Article or WebPage markup that names the work. A missing llms.txt is common on reference sites.";
  }
  if (pageType.id === "scripture") {
    return "Schema checks look for Book, CreativeWork, or WebPage. Narrative source text is not graded as a marketing article.";
  }
  return "Schema checks look for a page type such as WebPage, Product, SoftwareApplication, or FAQPage. Article schema and a publish date are not required.";
}
