import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Video } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { mediaQueryKey } from "@/lib/mediaItems";

type VideoItem = Pick<Tables<"featured_videos">, "title" | "video_url" | "thumbnail_url">;
type VideoSource = { type: "file" | "embed"; url: string };

const VIDEOS_PER_PAGE = 12;

function httpUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function videoSource(url: URL | null): VideoSource | null {
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, "");
  const [first, second] = url.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") {
    const videoId = host === "youtu.be" ? first : url.searchParams.get("v") ?? (
      ["shorts", "embed", "live"].includes(first) ? second : null
    );
    return videoId && /^[\w-]+$/.test(videoId)
      ? { type: "embed", url: `https://www.youtube.com/embed/${videoId}?rel=0` }
      : null;
  }

  if (host === "vimeo.com" || (host === "player.vimeo.com" && first === "video")) {
    const videoId = host === "vimeo.com" ? first : second;
    if (!videoId || !/^\d+$/.test(videoId)) return null;
    const player = new URL(`https://player.vimeo.com/video/${videoId}`);
    const hash = url.searchParams.get("h") ?? (host === "vimeo.com" ? second : null);
    if (hash) player.searchParams.set("h", hash);
    return { type: "embed", url: player.href };
  }

  return /\.(mp4|mov|webm|ogg)$/i.test(url.pathname) ||
    url.pathname.startsWith("/storage/v1/object/public/gallery-media/videos/")
    ? { type: "file", url: url.href }
    : null;
}

function VideoPlayer({ video, source, autoPlay = false }: {
  video: VideoItem;
  source: VideoSource | null;
  autoPlay?: boolean;
}) {
  const [unavailable, setUnavailable] = useState(false);

  if (!source || unavailable) return <p role="status">No se pudo cargar el reproductor.</p>;

  if (source.type === "embed") {
    return (
      <iframe
        src={source.url}
        title={video.title}
        className="aspect-video max-h-[65dvh] w-full rounded-md bg-black"
        allow="autoplay; encrypted-media; picture-in-picture; web-share"
        allowFullScreen
      />
    );
  }

  return (
    <video
      aria-label={video.title}
      src={source.url}
      poster={httpUrl(video.thumbnail_url)?.href}
      className="max-h-[65dvh] w-full rounded-md bg-black"
      controls
      autoPlay={autoPlay}
      playsInline
      preload="metadata"
      onError={() => setUnavailable(true)}
    />
  );
}

function VideoLink({ url }: { url: URL }) {
  return (
    <Button asChild variant="outline" className="justify-self-start">
      <a href={url.href} target="_blank" rel="noopener noreferrer">Abrir video original</a>
    </Button>
  );
}

export function MediaVideoPreview({ video }: { video: VideoItem }) {
  const url = httpUrl(video.video_url);
  return (
    <>
      <VideoPlayer key={url?.href} video={video} source={videoSource(url)} />
      {url ? <VideoLink url={url} /> : null}
    </>
  );
}

export function MediaVideos() {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const videosQuery = useInfiniteQuery({
    queryKey: [...mediaQueryKey, "videos"],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase
        .from("featured_videos")
        .select("id, title, description, video_url, thumbnail_url")
        .order("created_at", { ascending: false, nullsFirst: false })
        .order("id")
        .range(pageParam, pageParam + VIDEOS_PER_PAGE)
        .abortSignal(signal);
      if (error) throw error;

      return {
        videos: data.slice(0, VIDEOS_PER_PAGE),
        nextOffset: data.length > VIDEOS_PER_PAGE ? pageParam + VIDEOS_PER_PAGE : undefined,
      };
    },
    getNextPageParam: (page) => page.nextOffset,
  });
  const videos = videosQuery.data?.pages.flatMap((page) => page.videos) ?? [];

  return (
    <div className="space-y-6">
      {videosQuery.isPending ? <p role="status">Cargando videos…</p> : null}
      {videosQuery.isSuccess && videos.length === 0 ? <p role="status">Aún no hay videos disponibles.</p> : null}
      {videos.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((video) => {
            const url = httpUrl(video.video_url);
            const source = videoSource(url);
            const thumbnail = httpUrl(video.thumbnail_url);
            const isPlaying = playingId === video.id && Boolean(source);

            return (
              <Card key={video.id} className="min-w-0 overflow-hidden">
                {isPlaying ? (
                  <VideoPlayer key={source?.url} video={video} source={source} autoPlay />
                ) : (
                  <div className="flex aspect-video items-center justify-center bg-muted">
                    {thumbnail ? (
                      <img src={thumbnail.href} alt="" loading="lazy" className="h-full w-full object-contain" />
                    ) : (
                      <Video aria-hidden="true" className="h-10 w-10 text-muted-foreground" />
                    )}
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="break-words text-lg">{video.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {video.description ? <p className="break-words text-sm text-muted-foreground">{video.description}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    {source ? (
                      <Button type="button" aria-expanded={isPlaying} onClick={() => setPlayingId(isPlaying ? null : video.id)}>
                        {isPlaying ? "Cerrar reproductor" : "Ver aquí"}
                      </Button>
                    ) : null}
                    {url ? <VideoLink url={url} /> : <p className="text-sm text-muted-foreground">Video no disponible.</p>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}
      {videosQuery.isError ? <p role="alert">No se pudieron cargar los videos.</p> : null}
      {videosQuery.isError && !videosQuery.hasNextPage ? (
        <Button variant="outline" onClick={() => void videosQuery.refetch()}>Reintentar</Button>
      ) : null}
      {videosQuery.hasNextPage ? (
        <Button variant="outline" onClick={() => void videosQuery.fetchNextPage()} disabled={videosQuery.isFetchingNextPage}>
          {videosQuery.isFetchingNextPage ? "Cargando…" : "Ver más videos"}
        </Button>
      ) : null}
    </div>
  );
}
