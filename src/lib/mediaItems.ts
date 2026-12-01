import { supabase } from "@/integrations/supabase/client";

type MediaKind = "foto" | "video";

export const mediaQueryKey = ["multimedia"] as const;

const HOME_MEDIA_LIMIT = 4;

export const getMediaItemLink = (kind: MediaKind, id: string) =>
  `/media?${new URLSearchParams({ tipo: kind, pieza: id })}`;

export function getMediaKind(value: string | null) {
  return value === "foto" || value === "video" ? value : null;
}

export async function fetchHomeNationalMedia() {
  const [photos, videos] = await Promise.all([
    supabase
      .from("gallery_photos")
      .select("id, title, image_url, photo_date, created_at")
      .eq("is_national_phase", true)
      .order("photo_date", { ascending: false })
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(HOME_MEDIA_LIMIT),
    supabase
      .from("featured_videos")
      .select("id, title, thumbnail_url, created_at")
      .eq("is_national_phase", true)
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(HOME_MEDIA_LIMIT),
  ]);
  if (photos.error) throw photos.error;
  if (videos.error) throw videos.error;

  const items = [
    ...photos.data.map((photo) => ({
      id: photo.id,
      title: photo.title,
      kind: "foto" as const,
      cover: photo.image_url,
      date: Date.parse(photo.photo_date),
      uploadedAt: photo.created_at ? Date.parse(photo.created_at) : -Infinity,
    })),
    ...videos.data.map((video) => {
      const uploadedAt = video.created_at ? Date.parse(video.created_at) : -Infinity;
      return {
        id: video.id,
        title: video.title,
        kind: "video" as const,
        cover: video.thumbnail_url,
        date: uploadedAt,
        uploadedAt,
      };
    }),
  ];

  return items
    .sort((a, b) => b.date - a.date || b.uploadedAt - a.uploadedAt || b.id.localeCompare(a.id))
    .slice(0, HOME_MEDIA_LIMIT);
}

export async function fetchMediaItem(kind: MediaKind, id: string) {
  if (kind === "foto") {
    const { data, error } = await supabase
      .from("gallery_photos")
      .select("title, description, image_url")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data && { kind, ...data };
  }

  const { data, error } = await supabase
    .from("featured_videos")
    .select("title, description, video_url, thumbnail_url")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data && { kind, ...data };
}
