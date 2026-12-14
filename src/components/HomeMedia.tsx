import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Image, Play } from "lucide-react";
import { Link } from "react-router-dom";
import {
  fetchHomeMediaAlbums,
  fetchHomeMediaVideos,
  fetchHomeNationalPhotos,
  getMediaAlbumLink,
  getMediaItemLink,
  mediaQueryKey,
} from "@/lib/mediaItems";

type MediaCardProps = {
  title: string;
  to: string;
  cover: string | null;
  category?: string;
  video?: boolean;
};

function MediaCard({ title, to, cover, category, video = false }: MediaCardProps) {
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const Icon = video ? Play : Image;
  const showCover = cover && cover !== failedCover;

  return (
    <Link
      to={to}
      className="group relative isolate grid aspect-[3/2] min-w-0 overflow-hidden rounded-xl bg-secondary text-white shadow-lg transition-shadow hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {showCover && video && (
        <img src={cover} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-xl" />
      )}
      {showCover ? (
        <img
          src={cover}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-contain"
          onError={() => setFailedCover(cover)}
        />
      ) : (
        <Icon aria-hidden="true" className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-white/70" />
      )}
      {video && showCover && (
        <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/60 bg-black/60 transition-colors group-hover:bg-black/80">
          <Play aria-hidden="true" className="h-6 w-6" />
        </span>
      )}
      <div className="relative mt-auto min-w-0 bg-gradient-to-t from-black via-black/80 to-transparent px-4 pb-4 pt-12 sm:px-6 sm:pb-6 sm:pt-16">
        <h3 className="line-clamp-2 break-words text-xl font-bold leading-tight md:text-2xl">{title}</h3>
        {(video || category) && (
          <p className="mt-1 text-sm font-medium text-white/90">
            {video ? "Video" : <>Galería · <span className="capitalize">{category}</span></>}
          </p>
        )}
      </div>
    </Link>
  );
}

export function HomeMedia() {
  const albums = useQuery({
    queryKey: [...mediaQueryKey, "home-albums"],
    queryFn: ({ signal }) => fetchHomeMediaAlbums(signal),
    retry: false,
  });
  const videos = useQuery({
    queryKey: [...mediaQueryKey, "home-videos"],
    queryFn: ({ signal }) => fetchHomeMediaVideos(signal),
    retry: false,
  });
  const photos = useQuery({
    queryKey: [...mediaQueryKey, "home-national-photos"],
    queryFn: ({ signal }) => fetchHomeNationalPhotos(signal),
    retry: false,
  });
  const hasPhotos = Boolean(photos.data?.length);
  const isPending = albums.isPending || videos.isPending || photos.isPending;
  const hasError = albums.isError || videos.isError || photos.isError;
  const albumCards: MediaCardProps[] = (albums.data ?? []).map((album) => ({
    title: album.title,
    category: album.category,
    cover: album.gallery_photos[0]?.image_url ?? null,
    to: getMediaAlbumLink(album.id),
  }));
  const videoCards: MediaCardProps[] = (videos.data ?? []).map((video) => ({
    title: video.title,
    cover: video.thumbnail_url,
    to: getMediaItemLink("video", video.id),
    video: true,
  }));
  const cards = Array.from({ length: Math.max(albumCards.length, videoCards.length) },
    (_, index) => [albumCards[index], videoCards[index]])
    .flat()
    .filter((card) => card !== undefined);

  return (
    <section aria-labelledby="home-media" className="py-12 sm:py-16">
      <div className="container mx-auto px-4">
        <div className="mb-7 flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="home-media" className="text-3xl font-bold md:text-4xl">Galerías y videos</h2>
          <Link to="/media" className="inline-flex items-center gap-2 font-semibold text-secondary hover:text-primary">
            Ver toda la multimedia <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>

        {cards.length > 0 && (
          <div className={cards.length === 1 ? "max-w-3xl" : "grid gap-4 md:grid-cols-6 lg:gap-6"}>
            {cards.map((card, index) => (
              <div key={card.to} className={cards.length % 2 !== 0 && index >= cards.length - 3 ? "md:col-span-2" : "md:col-span-3"}>
                <MediaCard {...card} />
              </div>
            ))}
          </div>
        )}

        {hasPhotos && (
          <section aria-labelledby="home-media-photos" className={cards.length > 0 ? "mt-8" : undefined}>
            <h3 id="home-media-photos" className="mb-3 text-xl font-bold">Fotos de la Fase Nacional</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {photos.data?.map((photo) => (
                <MediaCard key={photo.id} title={photo.title} cover={photo.image_url} to={getMediaItemLink("foto", photo.id)} />
              ))}
            </div>
          </section>
        )}

        {cards.length === 0 && !hasPhotos && (
          <p role="status" className="text-muted-foreground">
            {isPending ? "Cargando multimedia…" : hasError ? "No se pudo cargar la multimedia." : "Aún no hay galerías ni videos disponibles."}
          </p>
        )}
      </div>
    </section>
  );
}
