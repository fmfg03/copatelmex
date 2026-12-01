import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FloatingWhatsApp } from "@/components/FloatingWhatsApp";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Calendar, Download, Play, Image as ImageIcon, Video, Radio } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { isVisibleMediaCategory } from "@/lib/mediaCategories";
import { fetchMediaItem, getMediaKind, mediaQueryKey } from "@/lib/mediaItems";

const getEmbeddedVideoUrl = (url: string) => {
  try {
    const parsedUrl = new URL(url);
    const hostname = parsedUrl.hostname.replace(/^www\./, "");

    if (hostname === "youtube.com" || hostname === "m.youtube.com") {
      const videoId = parsedUrl.searchParams.get("v");
      return videoId ? `https://www.youtube.com/embed/${videoId}?rel=0` : null;
    }

    if (hostname === "youtu.be") {
      const videoId = parsedUrl.pathname.replace("/", "");
      return videoId ? `https://www.youtube.com/embed/${videoId}?rel=0` : null;
    }

    if (hostname === "vimeo.com") {
      const videoId = parsedUrl.pathname.split("/").filter(Boolean)[0];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : null;
    }

    return null;
  } catch {
    return null;
  }
};

const getEmbeddedStreamUrl = (url: string, platform?: string | null) => {
  if (platform === "facebook") {
    try {
      const parsedUrl = new URL(url);
      if (parsedUrl.hostname.includes("facebook.com") || parsedUrl.hostname.includes("fb.watch")) {
        return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=1280`;
      }
    } catch {
      return null;
    }
  }

  if (platform === "embedded") {
    return url;
  }

  return getEmbeddedVideoUrl(url);
};

const isDirectVideoFile = (url: string) => {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    return pathname.endsWith(".mp4") || pathname.endsWith(".mov") || pathname.endsWith(".webm") || pathname.endsWith(".ogg") || pathname.includes("/storage/v1/object/public/");
  } catch {
    return false;
  }
};

type Orientation = "portrait" | "landscape";
const mediaIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function MediaItemPreview({ item }: { item: NonNullable<Awaited<ReturnType<typeof fetchMediaItem>>> }) {
  const [unavailable, setUnavailable] = useState(false);

  if (item.kind === "foto") {
    return unavailable ? <p role="status">No se pudo cargar la foto.</p> : (
      <img
        src={item.image_url}
        alt={item.title}
        className="max-h-[65dvh] w-full rounded-md object-contain"
        onError={() => setUnavailable(true)}
      />
    );
  }

  const videoUrl = /^https?:\/\//i.test(item.video_url) ? item.video_url : null;
  const embedUrl = videoUrl && getEmbeddedVideoUrl(videoUrl);

  return (
    <>
      {videoUrl && !unavailable && isDirectVideoFile(videoUrl) ? (
        <video
          src={videoUrl}
          poster={item.thumbnail_url ?? undefined}
          className="max-h-[65dvh] w-full rounded-md bg-black"
          controls
          playsInline
          preload="metadata"
          onError={() => setUnavailable(true)}
        />
      ) : embedUrl && !unavailable ? (
        <iframe
          src={embedUrl}
          title={item.title}
          className="aspect-video max-h-[65dvh] w-full rounded-md bg-black"
          allow="encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <p role="status">No se pudo cargar el reproductor.</p>
      )}
      {videoUrl && (
        <Button asChild variant="outline" className="justify-self-start">
          <a href={videoUrl} target="_blank" rel="noopener noreferrer">Abrir video original</a>
        </Button>
      )}
    </>
  );
}

const MediaGallery = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const mediaKind = getMediaKind(searchParams.get("tipo"));
  const mediaId = searchParams.get("pieza");
  const { data: mediaItem, isFetching: isLoadingItem } = useQuery({
    queryKey: [...mediaQueryKey, "item", mediaKind, mediaId],
    queryFn: () => (mediaKind && mediaId ? fetchMediaItem(mediaKind, mediaId) : null),
    enabled: Boolean(mediaKind && mediaId && mediaIdPattern.test(mediaId)),
    retry: false,
  });

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [orientations, setOrientations] = useState<Record<string, Orientation>>({});

  const handleMediaDims = (id: string, width: number, height: number) => {
    if (!width || !height) return;
    const next: Orientation = height > width ? "portrait" : "landscape";
    setOrientations((prev) => (prev[id] === next ? prev : { ...prev, [id]: next }));
  };
  const [playingStreamId, setPlayingStreamId] = useState<string | null>(null);

  // Fetch gallery photos
  const { data: photos } = useQuery({
    queryKey: ["gallery-photos", selectedCategory],
    queryFn: async () => {
      let query = supabase
        .from("gallery_photos")
        .select("*, categories(name)")
        .order("photo_date", { ascending: false });
      
      if (selectedCategory) {
        query = query.eq("category_id", selectedCategory);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  // Fetch featured videos
  const { data: videos } = useQuery({
    queryKey: ["featured-videos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("featured_videos")
        .select("*, categories(name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Fetch live streams
  const { data: streams } = useQuery({
    queryKey: ["live-streams"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("live_streams")
        .select("*, matches(*, home_team_id(team_name), away_team_id(team_name))")
        .order("scheduled_time", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  // Fetch categories for filtering
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const addToCalendar = (stream: any) => {
    const startDate = new Date(stream.scheduled_time);
    const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000); // 2 hours duration
    
    const formatDate = (date: Date) => {
      return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };

    const title = encodeURIComponent(stream.title);
    const description = encodeURIComponent(stream.description || '');
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${formatDate(startDate)}/${formatDate(endDate)}&details=${description}`;
    
    window.open(url, '_blank');
  };

  const mediaCategories = categories?.filter(isVisibleMediaCategory) || [];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <main className="container mx-auto px-4 py-8 mt-20">
        <div className="mb-8">
          <h1 ref={headingRef} tabIndex={-1} className="text-4xl font-bold mb-2">Medios y Multimedia</h1>
          <p className="text-muted-foreground">Revive los mejores momentos del torneo</p>
        </div>

        <Tabs key={mediaKind} defaultValue={mediaKind === "video" ? "videos" : "photos"} className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-8">
            <TabsTrigger value="photos" className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4" />
              Galería de Fotos
            </TabsTrigger>
            <TabsTrigger value="videos" className="flex items-center gap-2">
              <Video className="h-4 w-4" />
              Videos Destacados
            </TabsTrigger>
            <TabsTrigger value="streams" className="flex items-center gap-2">
              <Radio className="h-4 w-4" />
              Transmisiones
            </TabsTrigger>
          </TabsList>

          {/* Photo Gallery Tab */}
          <TabsContent value="photos" className="space-y-6">
            <div className="flex flex-wrap gap-2 mb-4">
              <Button
                variant={selectedCategory === null ? "default" : "outline"}
                onClick={() => setSelectedCategory(null)}
                size="sm"
              >
                Todas
              </Button>
              {mediaCategories.map((cat) => (
                <Button
                  key={cat.id}
                  variant={selectedCategory === cat.id ? "default" : "outline"}
                  onClick={() => setSelectedCategory(cat.id)}
                  size="sm"
                >
                  {cat.name}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {photos?.map((photo) => (
                <Card key={photo.id} className="overflow-hidden hover:shadow-lg transition-shadow">
                  <div className="aspect-video bg-muted relative">
                    <img
                      src={photo.image_url}
                      alt={photo.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <CardTitle className="text-lg">{photo.title}</CardTitle>
                      {isVisibleMediaCategory(photo.categories) && (
                        <Badge variant="secondary">{photo.categories.name}</Badge>
                      )}
                    </div>
                    <CardDescription>
                      {format(new Date(photo.photo_date), "dd 'de' MMMM, yyyy", { locale: es })}
                    </CardDescription>
                  </CardHeader>
                  {photo.description && (
                    <CardContent>
                      <p className="text-sm text-muted-foreground">{photo.description}</p>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>

            {!photos || photos.length === 0 && (
              <div className="text-center py-12">
                <ImageIcon className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground">No hay fotos disponibles en este momento</p>
              </div>
            )}
          </TabsContent>

          {/* Videos Tab */}
          <TabsContent value="videos" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {videos?.map((video) => {
                const orientation = orientations[video.id] ?? "landscape";
                const aspectClass = orientation === "portrait" ? "aspect-[9/16]" : "aspect-video";
                return (
                <Card key={video.id} className="overflow-hidden hover:shadow-lg transition-shadow">
                  <div className={`${aspectClass} bg-black relative overflow-hidden mx-auto w-full ${orientation === "portrait" ? "max-w-[60%]" : ""}`}>
                    {playingVideoId === video.id ? (
                      isDirectVideoFile(video.video_url) ? (
                        <video
                          src={video.video_url}
                          className="w-full h-full object-contain"
                          controls
                          autoPlay
                          playsInline
                          onLoadedMetadata={(e) => {
                            const el = e.currentTarget;
                            handleMediaDims(video.id, el.videoWidth, el.videoHeight);
                          }}
                        />
                      ) : getEmbeddedVideoUrl(video.video_url) ? (
                        <iframe
                          src={getEmbeddedVideoUrl(video.video_url) as string}
                          title={video.title}
                          className="w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-4 text-center">
                          <Video className="h-12 w-12 text-muted-foreground" />
                          <p className="text-sm text-muted-foreground">No se pudo embeber este video. Usa el enlace directo.</p>
                        </div>
                      )
                    ) : (
                      <button
                        type="button"
                        className="group relative h-full w-full cursor-pointer"
                        onClick={() => setPlayingVideoId(video.id)}
                      >
                        {video.thumbnail_url ? (
                          <img
                            src={video.thumbnail_url}
                            alt={video.title}
                            className="w-full h-full object-contain"
                            onLoad={(e) => {
                              const el = e.currentTarget;
                              handleMediaDims(video.id, el.naturalWidth, el.naturalHeight);
                            }}
                          />
                        ) : isDirectVideoFile(video.video_url) ? (
                          <video
                            src={video.video_url}
                            className="w-full h-full object-contain"
                            preload="metadata"
                            muted
                            playsInline
                            onLoadedMetadata={(e) => {
                              const el = e.currentTarget;
                              handleMediaDims(video.id, el.videoWidth, el.videoHeight);
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Video className="h-12 w-12 text-muted-foreground" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity group-hover:bg-black/50">
                          <Play className="h-16 w-16 text-white" />
                        </div>
                      </button>
                    )}
                  </div>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-lg">{video.title}</CardTitle>
                      <Badge variant="outline">
                        {video.video_type === 'highlight' && 'Jugada'}
                        {video.video_type === 'interview' && 'Entrevista'}
                        {video.video_type === 'summary' && 'Resumen'}
                      </Badge>
                    </div>
                    {isVisibleMediaCategory(video.categories) && (
                      <Badge variant="secondary" className="w-fit">{video.categories.name}</Badge>
                    )}
                  </CardHeader>
                  <CardContent>
                    {video.description ? (
                      <p className="text-sm text-muted-foreground mb-4">{video.description}</p>
                    ) : null}
                    {(() => {
                      const isDirectFile = isDirectVideoFile(video.video_url);
                      const hasEmbeddedUrl = Boolean(getEmbeddedVideoUrl(video.video_url));

                      return (
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={() => setPlayingVideoId(video.id)}>
                        <Play className="h-4 w-4 mr-2" />
                        {playingVideoId === video.id ? "Reproduciendo" : "Ver aquí"}
                      </Button>
                      {!isDirectFile && hasEmbeddedUrl ? (
                        <Button asChild variant="outline" className="flex-1">
                          <a href={video.video_url} target="_blank" rel="noopener noreferrer">
                            Abrir enlace
                          </a>
                        </Button>
                      ) : null}
                    </div>
                      );
                    })()}
                  </CardContent>
                </Card>
                );
              })}
            </div>

            {!videos || videos.length === 0 && (
              <div className="text-center py-12">
                <Video className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground">No hay videos disponibles en este momento</p>
              </div>
            )}
          </TabsContent>

          {/* Live Streams Tab */}
          <TabsContent value="streams" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {streams?.map((stream) => (
                <Card key={stream.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle>{stream.title}</CardTitle>
                      <Badge 
                        variant={
                          stream.status === 'live' ? 'default' : 
                          stream.status === 'finished' ? 'secondary' : 
                          'outline'
                        }
                      >
                        {stream.status === 'live' && '🔴 En Vivo'}
                        {stream.status === 'finished' && 'Finalizado'}
                        {stream.status === 'scheduled' && 'Programado'}
                      </Badge>
                    </div>
                    <CardDescription className="flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      {format(new Date(stream.scheduled_time), "EEEE, dd 'de' MMMM 'a las' HH:mm", { locale: es })}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {playingStreamId === stream.id && (getEmbeddedStreamUrl(stream.stream_url, stream.platform) || isDirectVideoFile(stream.stream_url)) ? (
                      <div className="aspect-video bg-muted rounded-lg overflow-hidden">
                        {isDirectVideoFile(stream.stream_url) ? (
                          <video
                            src={stream.stream_url}
                            className="w-full h-full object-cover"
                            controls
                            autoPlay
                            playsInline
                          />
                        ) : (
                          <iframe
                            src={getEmbeddedStreamUrl(stream.stream_url, stream.platform) as string}
                            className="w-full h-full"
                            title={stream.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                          />
                        )}
                      </div>
                    ) : null}

                    {stream.description && (
                      <p className="text-sm text-muted-foreground">{stream.description}</p>
                    )}
                    
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {stream.platform === 'youtube' && 'YouTube'}
                        {stream.platform === 'facebook' && 'Facebook Live'}
                        {stream.platform === 'embedded' && 'En vivo aquí'}
                      </Badge>
                    </div>

                    <div className="flex gap-2">
                      {stream.status !== 'finished' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => addToCalendar(stream)}
                          className="flex-1"
                        >
                          <Download className="h-4 w-4 mr-2" />
                          Agregar a Calendario
                        </Button>
                      )}
                      
                      {getEmbeddedStreamUrl(stream.stream_url, stream.platform) || isDirectVideoFile(stream.stream_url) ? (
                        <Button
                          variant={stream.status === "finished" ? "secondary" : "default"}
                          size="sm"
                          className="flex-1"
                          onClick={() => setPlayingStreamId(stream.id)}
                        >
                          <Play className="h-4 w-4 mr-2" />
                          {stream.status === "finished" ? "Ver Repetición Aquí" : "Ver Aquí"}
                        </Button>
                      ) : null}

                      <Button asChild variant="outline" size="sm" className="flex-1">
                        <a href={stream.stream_url} target="_blank" rel="noopener noreferrer">
                          <Play className="h-4 w-4 mr-2" />
                          {stream.status === "finished" ? "Abrir Repetición" : "Abrir Enlace"}
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {!streams || streams.length === 0 && (
              <div className="text-center py-12">
                <Radio className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <p className="text-muted-foreground">No hay transmisiones programadas en este momento</p>
              </div>
            )}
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
