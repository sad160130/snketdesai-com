import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeHtml } from "./html";
import { detectPageType } from "./page-type";

const EM_DASH = new RegExp(String.fromCharCode(0x2014));

describe("page type detection", () => {
  it("treats the site root as a homepage even when Article schema is present", () => {
    const detected = detectPageType({
      url: "https://example.com/",
      ogType: "article",
      jsonLdTypes: ["Article"],
      articlePresent: true,
      hasDateSignal: true,
    });
    assert.equal(detected.id, "homepage");
    assert.equal(detected.label, "Homepage");
    assert.equal(EM_DASH.test(detected.reason), false);
  });

  it("detects a blog post from og:type, JSON-LD, or a dated path", () => {
    assert.equal(
      detectPageType({
        url: "https://example.com/notes/fetched-and-cited",
        ogType: "article",
        jsonLdTypes: [],
        articlePresent: false,
        hasDateSignal: false,
      }).id,
      "article",
    );
    assert.equal(
      detectPageType({
        url: "https://example.com/notes/fetched-and-cited",
        ogType: "website",
        jsonLdTypes: ["BlogPosting"],
        articlePresent: false,
        hasDateSignal: false,
      }).id,
      "article",
    );
    assert.equal(
      detectPageType({
        url: "https://example.com/blog/how-ai-search-works",
        ogType: null,
        jsonLdTypes: [],
        articlePresent: false,
        hasDateSignal: false,
      }).id,
      "article",
    );
  });

  it("treats a landing or tool URL as a general page", () => {
    const detected = detectPageType({
      url: "https://example.com/pricing",
      ogType: "website",
      jsonLdTypes: ["WebPage"],
      articlePresent: false,
      hasDateSignal: false,
    });
    assert.equal(detected.id, "other");
    assert.equal(detected.label, "Other / General Landing or Tool Page");
  });

  it("does not treat a blog index as an article", () => {
    assert.equal(
      detectPageType({
        url: "https://example.com/blog",
        ogType: "website",
        jsonLdTypes: ["CollectionPage"],
        articlePresent: false,
        hasDateSignal: false,
      }).id,
      "other",
    );
  });

  it("reads og:type and page type from HTML", () => {
    const homepage = analyzeHtml(
      `<!doctype html><html><head>
        <meta property="og:type" content="website">
        <script type="application/ld+json">{"@type":"Organization","name":"Example"}</script>
      </head><body><main><h1>Example</h1></main></body></html>`,
      "https://example.com/",
    );
    assert.equal(homepage.ogType, "website");
    assert.equal(homepage.pageType.id, "homepage");

    const article = analyzeHtml(
      `<!doctype html><html><head>
        <meta property="og:type" content="article">
        <script type="application/ld+json">{"@type":"Article","headline":"Hello"}</script>
      </head><body><article><h1>Hello</h1></article></body></html>`,
      "https://example.com/blog/hello",
    );
    assert.equal(article.pageType.id, "article");
  });
});
