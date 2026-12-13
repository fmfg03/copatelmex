import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Image, Play } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { fetchHomeNationalMedia, getMediaItemLink, mediaQueryKey } from "@/lib/mediaItems";

type HomeMediaItem = Awaited<ReturnType<typeof fetchHomeNationalMedia>>[number];

function MediaCard({ item, featured = false }: { item: HomeMediaItem; featured?: boolean }) {
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const KindIcon = item.kind === "video" ? Play : Image;

  return (
    <Link
      to={getMediaItemLink(item.kind, item.id)}
      className="group relative flex min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm transition-shadow hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div className={featured ? "relative min-h-64 w-full overflow-hidden bg-muted" : "relative w-28 shrink-0 self-stretch overflow-hidden bg-muted sm:w-36"}>
        {item.cover && item.cover !== failedCover ? (
          <img
            src={item.cover}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
            onError={() => setFailedCover(item.cover)}
          />
        ) : (
          <KindIcon aria-hidden="true" className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />
        )}
        {featured && <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/20" />}
      </div>
      <div className={featured ? "absolute inset-x-0 bottom-0 p-5 text-white sm:p-6" : "flex min-h-24 min-w-0 flex-col justify-center p-4"}>
        <span className={`mb-1 inline-flex items-center gap-1.5 text-xs font-medium ${featured ? "text-white/90" : "text-muted-foreground"}`}>
          <KindIcon aria-hidden="true" className="h-4 w-4" />
          {item.kind === "video" ? "Video" : "Foto"}
        </span>
        <h3 className={featured ? "line-clamp-3 text-xl font-bold sm:text-2xl" : "line-clamp-3 text-sm font-bold group-hover:text-primary sm:text-base"}>
          {item.title}
        </h3>
      </div>
    </Link>
  );
}

export function HomeNationalMedia() {
  const { data, isError } = useQuery({
    queryKey: [...mediaQueryKey, "home-national"],
    queryFn: fetchHomeNationalMedia,
    retry: false,
  });

  if (isError || !data?.length) return null;
  const [featured, ...recent] = data;

  return (
    <section aria-labelledby="home-national-media" className="py-12 sm:py-16">
      <div className="container mx-auto px-4">
        <div className="mb-7 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="home-national-media" className="text-3xl font-bold md:text-4xl">Multimedia de la Fase Nacional</h2>
          <Link to="/media" className="inline-flex items-center gap-2 font-semibold text-secondary hover:text-primary">
            Ver toda la multimedia <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
        <div className={recent.length ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
          <MediaCard key={`${featured.kind}-${featured.id}`} item={featured} featured />
          {recent.length > 0 && (
            <div className="grid gap-4">
              {recent.map((item) => <MediaCard key={`${item.kind}-${item.id}`} item={item} />)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
