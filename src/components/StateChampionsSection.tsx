import { useQuery } from "@tanstack/react-query";
import { StateChampionsBanner } from "@/components/StateChampionsBanner";
import { fetchPublishedChampions } from "@/lib/stateChampionsApi";

export function StateChampionsSection() {
  const { data: champions } = useQuery({
    queryKey: ["published-state-champions"],
    queryFn: fetchPublishedChampions,
    retry: false,
  });

  if (!champions?.length) return null;

  return (
    <div className="bg-background py-12 md:py-16">
      <div className="container mx-auto px-4">
        <StateChampionsBanner champions={champions} />
      </div>
    </div>
  );
}
