import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aiTrafficDashboard, firstQuery, kitHref, toolModeFromQuery } from "./ai-search-kit";

describe("tool hub routes", () => {
  it("builds compare and extract links and forwards url and competitor", () => {
    assert.equal(kitHref("audit"), "/ai-search-measurement-kit");
    assert.equal(
      kitHref("compare", { url: "https://www.spoteasy.com", competitor: "https://www.apartments.com" }),
      "/ai-search-measurement-kit?mode=compare&url=https%3A%2F%2Fwww.spoteasy.com&competitor=https%3A%2F%2Fwww.apartments.com",
    );
    assert.equal(
      kitHref("extract", { url: "https://www.spoteasy.com", competitor: "https://www.apartments.com" }),
      "/ai-search-measurement-kit?mode=extract&url=https%3A%2F%2Fwww.spoteasy.com&competitor=https%3A%2F%2Fwww.apartments.com",
    );
    assert.equal(kitHref("dashboard"), "/ai-search-measurement-kit?mode=dashboard");
    assert.equal(
      aiTrafficDashboard.templateUrl,
      "https://lookerstudio.google.com/reporting/ea16b6e6-df41-408f-9076-61c28b155e02",
    );
    assert.equal(
      aiTrafficDashboard.embedUrl,
      "https://lookerstudio.google.com/embed/reporting/ea16b6e6-df41-408f-9076-61c28b155e02",
    );
  });

  it("reads mode, url, and competitor from query values", () => {
    assert.equal(toolModeFromQuery({}), "audit");
    assert.equal(toolModeFromQuery({ mode: "extract" }), "extract");
    assert.equal(toolModeFromQuery({ mode: "dashboard" }), "dashboard");
    assert.equal(
      toolModeFromQuery({ mode: "dashboard", competitor: "https://www.apartments.com" }),
      "dashboard",
    );
    assert.equal(toolModeFromQuery({ competitorUrl: "https://www.apartments.com" }), "compare");
    assert.equal(firstQuery(["", " https://www.spoteasy.com "]), "https://www.spoteasy.com");
    assert.equal(firstQuery(undefined), null);
  });
});
