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
    const ready = result.sections.find((section) => section.sectionHeading === "Fetched is not cited");
    const fluff = result.sections.find((section) => section.sectionHeading === "Background thoughts");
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
        pageType: result.pageType,
        queryMatch: result.queryMatch,
        citationCheck: result.citationCheck,
        validationNote: result.validationNote,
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

  it("strips edit links, splits long sections, and drops appendix lists", () => {
    const html = `<!doctype html><html><body><main>
      <h1>PageRank</h1>
      <p>PageRank is an algorithm that ranks web pages by their links. It was published in 1998.</p>
      <h2>History</h2>
      <h3>Origins</h3>
      <p>PageRank was developed by Larry Page and Sergey Brin at Stanford. The first paper described a link graph of the web.</p>
      <h2>Variations</h2>
      <p><a href="/w/index.php?title=PageRank&amp;action=edit&amp;section=4">edit</a></p>
      <h2>See also</h2>
      <ul><li><a href="https://en.wikipedia.org/wiki/Google">Google</a></li></ul>
      <h2>Long chapter</h2>
      <p>${"In the beginning God created the heaven and the earth. ".repeat(80)}</p>
    </main></body></html>`;
    const result = buildExtractionFromHtml(html, "https://en.wikipedia.org/wiki/PageRank");
    assert.doesNotMatch(result.cleanMarkdown, /\[edit\]|action=edit/);
    assert.equal(result.sections.some((section) => /see also/i.test(section.sectionHeading)), false);
    const history = result.sections.filter((section) => section.sectionHeading === "History");
    assert.ok(history.length >= 1);
    assert.ok(history.some((section) => /Larry Page|Stanford|Origins/i.test(section.markdown)));
    const long = result.sections.filter((section) => section.sectionHeading === "Long chapter");
    assert.ok(long.length > 1);
    assert.equal(long.every((section) => section.wordCount <= 180), true);
    assert.equal(long.every((section) => section.verdict !== "Citation-Ready" || section.wordCount <= 180), true);
    const variations = result.sections.find((section) => section.sectionHeading === "Variations");
    assert.equal(variations, undefined);
  });

  it("requires a named entity and can grade against a query", () => {
    const html = `<!doctype html><html><body><main>
      <h2>Development</h2>
      <p>It was developed later by a small team. The work continued for several years after the first draft.</p>
      <h2>Definition</h2>
      <p>PageRank is an algorithm that ranks web pages by the links pointing at them. Google used PageRank in 1998.</p>
    </main></body></html>`;
    const result = buildExtractionFromHtml(html, "https://example.com/pagerank", false, {
      query: "What is PageRank?",
      citationAnswer: "PageRank is an algorithm that ranks web pages. Source: https://example.com/pagerank",
    });
    const development = result.sections.find((section) => section.sectionHeading === "Development");
    const definition = result.sections.find((section) => section.sectionHeading === "Definition");
    assert.ok(development);
    assert.ok(definition);
    assert.equal(development.signals.namedEntity, false);
    assert.equal(definition.signals.namedEntity, true);
    assert.equal(definition.signals.attributeValue, true);
    assert.ok((definition.queryCoverage ?? 0) >= (development.queryCoverage ?? 0));
    assert.equal(result.queryMatch?.bestHeading, definition.heading);
    assert.equal(result.citationCheck.urlCited, true);
    assert.match(result.validationNote, /not a live check/i);
  });

  it("does not tell a scripture page to become a bullet list", () => {
    const html = `<!doctype html><html><body><main>
      <h2>Chapter 24</h2>
      <p>And Abraham was old, and well stricken in age: and the LORD had blessed Abraham in all things. And Abraham said unto his eldest servant of his house, that ruled over all that he had, Put, I pray thee, thy hand under my thigh.</p>
    </main></body></html>`;
    const result = buildExtractionFromHtml(html, "https://en.wikisource.org/wiki/Bible_(King_James)/Genesis");
    assert.equal(result.pageType.id, "scripture");
    const chapter = result.sections.find((section) => section.sectionHeading === "Chapter 24");
    assert.ok(chapter);
    assert.equal(chapter.fixes.some((fix) => /bullet list/i.test(fix)), false);
  });
});
