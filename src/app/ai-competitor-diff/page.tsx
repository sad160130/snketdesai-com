import { permanentRedirect } from "next/navigation";
import { firstQuery, kitHref } from "@/config/ai-search-kit";

type Query = Record<string, string | string[] | undefined>;

export default async function AiCompetitorDiffPage({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams;
  permanentRedirect(
    kitHref("compare", {
      url: firstQuery(params.url),
      competitor: firstQuery(params.competitor) ?? firstQuery(params.competitorUrl),
    }),
  );
}
