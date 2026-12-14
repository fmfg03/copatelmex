import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Image as ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MediaVideoPreview, MediaVideos } from "@/components/MediaVideos";
import { FloatingWhatsApp } from "@/components/FloatingWhatsApp";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchMediaAlbum, fetchMediaItem, getMediaKind, mediaQueryKey } from "@/lib/mediaItems";
import { useGalleryAlbumPhotos } from "@/hooks/useGalleryAlbumPhotos";
import { formatMediaDate, MEDIA_ALBUM_CATEGORIES, type MediaAlbumCategory } from "@/lib/mediaAlbums";

const ALBUMS_PER_PAGE = 24;

type AlbumSummary = Pick<Tables<"media_albums">, "id" | "title" | "album_date">;

const mediaIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function MediaItemPreview({ item }: { item: NonNullable<Awaited<ReturnType<typeof fetchMediaItem>>> }) {
  const [unavailable, setUnavailable] = useState(false);

  if (item.kind === "video") return <MediaVideoPreview video={item} />;

  return unavailable ? <p role="status">No se pudo cargar la foto.</p> : (
    <img
      src={item.image_url}
      alt={item.title}
      className="max-h-[65dvh] w-full rounded-md object-contain"
      onError={() => setUnavailable(true)}
    />
  );
}

const MediaGallery = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mediaKind = getMediaKind(searchParams.get("tipo"));
  const mediaId = searchParams.get("pieza");
  const albumId = searchParams.get("album");
  const { data: mediaItem, isFetching: isLoadingItem } = useQuery({
    queryKey: [...mediaQueryKey, "item", mediaKind, mediaId],
    queryFn: () => (mediaKind && mediaId ? fetchMediaItem(mediaKind, mediaId) : null),
    enabled: Boolean(mediaKind && mediaId && mediaIdPattern.test(mediaId)),
    retry: false,
  });

  const [selectedCategory, setSelectedCategory] = useState<MediaAlbumCategory>("femenil");
  const [browsedAlbum, setBrowsedAlbum] = useState<AlbumSummary | null>(null);
  const linkedAlbum = useQuery({
    queryKey: [...mediaQueryKey, "album", albumId],
    queryFn: ({ signal }) => albumId ? fetchMediaAlbum(albumId, signal) : null,
    enabled: albumId !== null && mediaIdPattern.test(albumId),
    retry: false,
  });
  const linkedCategory = MEDIA_ALBUM_CATEGORIES.find((item) => item.value === linkedAlbum.data?.category);
  const category = linkedCategory?.value ?? selectedCategory;
  const selectedAlbum = albumId === null ? browsedAlbum : linkedAlbum.data;

  const albumsQuery = useInfiniteQuery({
    queryKey: ["media-albums", category],
    enabled: albumId === null,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase
        .from("media_albums")
        .select("id, title, album_date, gallery_photos!inner(image_url)")
        .eq("category", category)
        .order("album_date", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .order("created_at", { referencedTable: "gallery_photos" })
        .order("id", { referencedTable: "gallery_photos" })
        .limit(1, { referencedTable: "gallery_photos" })
        .range(pageParam, pageParam + ALBUMS_PER_PAGE)
        .abortSignal(signal);
      if (error) throw error;

      return {
        albums: data.slice(0, ALBUMS_PER_PAGE),
        nextOffset: data.length > ALBUMS_PER_PAGE ? pageParam + ALBUMS_PER_PAGE : undefined,
      };
    },
    getNextPageParam: (page) => page.nextOffset,
  });

  const photosQuery = useGalleryAlbumPhotos(selectedAlbum?.id);
  const albums = albumsQuery.data?.pages.flatMap((page) => page.albums) ?? [];
  const photos = photosQuery.data?.pages.flatMap((page) => page.photos) ?? [];
  const categoryLabel = MEDIA_ALBUM_CATEGORIES.find((item) => item.value === category)?.label;

  const showAlbumList = (nextCategory: MediaAlbumCategory) => {
    setSelectedCategory(nextCategory);
    setBrowsedAlbum(null);
    if (albumId !== null) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("album");
      setSearchParams(nextParams, { replace: true });
    }
  };

  const changeCategory = (value: string) => {
    const nextCategory = MEDIA_ALBUM_CATEGORIES.find((item) => item.value === value);
    if (!nextCategory) return;
    showAlbumList(nextCategory.value);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="container mx-auto mt-20 min-h-[55vh] px-4 py-8">
        <h1 ref={headingRef} tabIndex={-1} className="mb-6 text-3xl font-bold sm:text-4xl">Medios y Multimedia</h1>

        <Tabs key={albumId === null ? mediaKind : "album"} defaultValue={mediaKind === "video" ? "videos" : "albums"} className="space-y-5">
          <TabsList aria-label="Tipo de multimedia" className="grid w-full max-w-xs grid-cols-2">
            <TabsTrigger value="albums">Álbumes</TabsTrigger>
            <TabsTrigger value="videos">Videos</TabsTrigger>
          </TabsList>

          <TabsContent value="albums">
            <Tabs value={category} onValueChange={changeCategory}>
              <TabsList aria-label="Categorías de multimedia" className="mb-6 grid h-auto w-full max-w-lg grid-cols-3">
                {MEDIA_ALBUM_CATEGORIES.map((item) => (
                  <TabsTrigger key={item.value} value={item.value} className="px-1 py-2 sm:px-4">
                    {item.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value={category} className="space-y-6">
                {(selectedAlbum || albumId !== null) && (
                  <Button variant="ghost" className="-ml-3" onClick={() => showAlbumList(category)}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Volver a álbumes
                  </Button>
                )}
                {selectedAlbum ? (
                  <>
                    <div>
                      <h2 className="text-2xl font-semibold">{selectedAlbum.title}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">{formatMediaDate(selectedAlbum.album_date)}</p>
                    </div>
                    {photosQuery.isPending ? <p role="status">Cargando fotos…</p> : null}
                    {photos.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {photos.map((photo) => (
                          <Card key={photo.id} className="overflow-hidden">
                            <a
                              className="block bg-muted focus-visible:outline-ring"
                              href={/^https?:\/\//i.test(photo.image_url) ? photo.image_url : undefined}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <img src={photo.image_url} alt={photo.title} loading="lazy" className="aspect-[3/2] w-full object-contain" />
                            </a>
                            <CardContent className="space-y-1 p-4">
                              <h3 className="font-medium">{photo.title}</h3>
                              {photo.description ? <p className="text-sm text-muted-foreground">{photo.description}</p> : null}
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    ) : null}
                    {photosQuery.isSuccess && photos.length === 0 ? <p role="status">Este álbum aún no tiene fotos.</p> : null}
                    {photosQuery.isError ? <p role="alert">No se pudieron cargar las fotos.</p> : null}
                    {photosQuery.isError && !photosQuery.hasNextPage ? (
                      <Button variant="outline" onClick={() => void photosQuery.refetch()}>Reintentar</Button>
                    ) : null}
                    {photosQuery.hasNextPage ? (
                      <Button variant="outline" onClick={() => void photosQuery.fetchNextPage()} disabled={photosQuery.isFetchingNextPage}>
                        {photosQuery.isFetchingNextPage ? "Cargando…" : "Ver más fotos"}
                      </Button>
                    ) : null}
                  </>
                ) : albumId !== null ? (
                  <>
                    <p role="status">
                      {linkedAlbum.isFetching ? "Cargando álbum…" : linkedAlbum.isError ? "No se pudo cargar el álbum." : "Este álbum ya no está disponible."}
                    </p>
                    {linkedAlbum.isError && (
                      <Button variant="outline" onClick={() => void linkedAlbum.refetch()}>Reintentar</Button>
                    )}
                  </>
                ) : (
                  <>
                    {albumsQuery.isPending ? <p role="status">Cargando álbumes…</p> : null}
                    {albums.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {albums.map((album) => (
                          <button
                            key={album.id}
                            type="button"
                            onClick={() => setBrowsedAlbum(album)}
                            className="group rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <Card className="h-full overflow-hidden transition-shadow group-hover:shadow-md">
                              <div className="aspect-[3/2] bg-muted">
                                <img src={album.gallery_photos[0]?.image_url} alt="" loading="lazy" className="h-full w-full object-contain" />
                              </div>
                              <CardHeader>
                                <CardTitle className="break-words text-lg">{album.title}</CardTitle>
                                <CardDescription>{formatMediaDate(album.album_date)}</CardDescription>
                              </CardHeader>
                            </Card>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {albumsQuery.isSuccess && albums.length === 0 ? (
                      <div className="rounded-lg border border-dashed py-12 text-center text-muted-foreground" role="status">
                        <ImageIcon aria-hidden="true" className="mx-auto mb-3 h-8 w-8" />
                        Aún no hay álbumes en {categoryLabel}.
                      </div>
                    ) : null}
                    {albumsQuery.isError ? <p role="alert">No se pudieron cargar los álbumes.</p> : null}
                    {albumsQuery.isError && !albumsQuery.hasNextPage ? (
                      <Button variant="outline" onClick={() => void albumsQuery.refetch()}>Reintentar</Button>
                    ) : null}
                    {albumsQuery.hasNextPage ? (
                      <Button variant="outline" onClick={() => void albumsQuery.fetchNextPage()} disabled={albumsQuery.isFetchingNextPage}>
                        {albumsQuery.isFetchingNextPage ? "Cargando…" : "Ver más álbumes"}
                      </Button>
                    ) : null}
                  </>
                )}
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="videos">
            <MediaVideos />
          </TabsContent>
        </Tabs>
        <Dialog
          open={mediaId !== null}
          onOpenChange={(open) => {
            if (open) return;
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete("pieza");
            setSearchParams(nextParams, { replace: true });
          }}
        >
          <DialogContent
            className="max-h-[90dvh] max-w-3xl overflow-y-auto"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              headingRef.current?.focus();
            }}
          >
            <DialogHeader className="min-w-0 pr-6">
              <DialogTitle className="break-words">{mediaItem?.title ?? "Multimedia"}</DialogTitle>
              <DialogDescription className={mediaItem?.description ? "break-words" : "sr-only"}>
                {mediaItem?.description || "Vista de la pieza seleccionada"}
              </DialogDescription>
            </DialogHeader>
            {mediaItem ? <MediaItemPreview key={`${mediaKind}-${mediaId}`} item={mediaItem} /> : (
              <p role="status">{isLoadingItem ? "Cargando multimedia…" : "Esta pieza ya no está disponible."}</p>
            )}
          </DialogContent>
        </Dialog>
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
};

export default MediaGallery;
