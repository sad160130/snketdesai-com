import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildExtractionFromHtml, extractionToBrief } from "./extract";

const EM_DASH = new RegExp(String.fromCharCode(0x2014));

const article = `<!doctype html><html><head><title>Citations</title><script>window.app=1</script><style>.x{}</style></head><body>
<nav>Home</nav>
<header>Site</header>
<div class="cookie-banner">Accept cookies</div>
<main>
  <h1>What AI bots see</h1>
  <p>AI search bots read the first HTML response. They do not wait for a script to paint the article.</p>
  <h2>Fetched is not cited</h2>
  <p>A fetch is the download. A citation is a quoted passage. In a 2024 study of 120 answers, only 18 percent of fetched URLs were quoted. See the <a href="https://www.mediapost.com/example">MediaPost column</a> for the split.</p>
  <ul><li>Allow OAI-SearchBot.</li><li>Put the answer in the first 80 words.</li></ul>
  <h2>Background thoughts</h2>
  <p>In this section we will explore many ideas about the future of content and why teams should think deeply about the journey of a paragraph before they publish anything at all. ${"word ".repeat(180)}</p>
</main>
<footer>Copyright</footer>
</body></html>`;

const shell = `<!doctype html><html><body><div id="__next"></div><script src="/a.js"></script><script src="/b.js"></script><noscript>Please enable JavaScript.</noscript></body></html>`;

describe("passage extraction", () => {
  it("drops chrome and grades a quotable section above fluff", () => {
    const result = buildExtractionFromHtml(article, "https://example.com/article");
    assert.equal(result.diagnostics.contentRoot, "main");
    assert.equal(result.diagnostics.jsDependencyRisk, "Low");
    assert.match(result.cleanMarkdown, /## Fetched is not cited/);
    assert.doesNotMatch(result.cleanMarkdown, /Accept cookies|Copyright|window\.app/);
    assert.match(result.cleanMarkdown, /\]\(https:\/\/www\.mediapost\.com\/example\)/);
    const ready = result.sections.find((section) => section.heading === "Fetched is not cited");
    const fluff = result.sections.find((section) => section.heading === "Background thoughts");
    assert.ok(ready);
    assert.ok(fluff);
    assert.ok(ready.score > fluff.score);
    assert.equal(ready.signals.facts, true);
    assert.equal(ready.signals.structured, true);
    assert.equal(fluff.verdict === "Citation-Ready", false);
    assert.ok(fluff.fixes.length >= 1 && fluff.fixes.length <= 2);
    const brief = extractionToBrief(
      {
        normalizedUrl: "https://example.com/article",
        diagnostics: result.diagnostics,
        passageReadinessScore: result.passageReadinessScore,
        citationReadyCount: result.citationReadyCount,
        needsTighteningCount: result.needsTighteningCount,
        lowCitabilityCount: result.lowCitabilityCount,
        topFixes: result.topFixes,
        sections: result.sections,
      },
      {
        columnTitle: "Why What's Fetched Isn't Always Cited In AI Search",
        columnHref: "https://www.mediapost.com/example",
        toolUrl: "https://www.snketdesai.com/ai-passage-extractor",
      },
    );
    assert.equal(EM_DASH.test(brief), false);
    assert.equal(EM_DASH.test(result.topFixes.join(" ")), false);
    assert.match(brief, /Snket Desai, Director of SEO, Spot Easy/);
  });

  it("flags a JavaScript shell", () => {
    const result = buildExtractionFromHtml(shell, "https://example.com/");
    assert.equal(result.diagnostics.jsDependencyRisk, "High");
    assert.match(result.diagnostics.jsDependencyNote, /JavaScript shell/);
    assert.equal(EM_DASH.test(result.diagnostics.jsDependencyNote), false);
  });
});
