import { supabase } from "@/integrations/supabase/client";

type MediaKind = "foto" | "video";

export const mediaQueryKey = ["multimedia"] as const;

const HOME_MEDIA_LIMIT = 3;

export const getMediaAlbumLink = (id: string) =>
  `/media?${new URLSearchParams({ album: id })}`;

export const getMediaItemLink = (kind: MediaKind, id: string) =>
  `/media?${new URLSearchParams({ tipo: kind, pieza: id })}`;

export function getMediaKind(value: string | null) {
  return value === "foto" || value === "video" ? value : null;
}

function queryHomeAlbums(national: boolean, signal: AbortSignal) {
  const albums = supabase
    .from("media_albums")
    .select("id, title, category, gallery_photos!inner(image_url)");
  const query = national ? albums.eq("gallery_photos.is_national_phase", true) : albums;

  return query
    .order("album_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .order("created_at", { referencedTable: "gallery_photos" })
    .order("id", { referencedTable: "gallery_photos" })
    .limit(1, { referencedTable: "gallery_photos" })
    .limit(HOME_MEDIA_LIMIT)
    .abortSignal(signal);
}

export async function fetchHomeMediaAlbums(signal: AbortSignal) {
  const [national, recent] = await Promise.all([
    queryHomeAlbums(true, signal),
    queryHomeAlbums(false, signal),
  ]);
  if (national.error && recent.error) throw recent.error;

  const nationalAlbums = national.data ?? [];
  const nationalIds = new Set(nationalAlbums.map(({ id }) => id));
  return [...nationalAlbums, ...(recent.data ?? []).filter(({ id }) => !nationalIds.has(id))]
    .slice(0, HOME_MEDIA_LIMIT);
}

export async function fetchHomeMediaVideos(signal: AbortSignal) {
  const { data, error } = await supabase
    .from("featured_videos")
    .select("id, title, thumbnail_url")
    .order("is_national_phase", { ascending: false })
    .order("created_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .limit(HOME_MEDIA_LIMIT)
    .abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function fetchHomeNationalPhotos(signal: AbortSignal) {
  const { data, error } = await supabase
    .from("gallery_photos")
    .select("id, title, image_url")
    .is("album_id", null)
    .eq("is_national_phase", true)
    .order("photo_date", { ascending: false })
    .order("created_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .limit(4)
    .abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function fetchMediaAlbum(id: string, signal: AbortSignal) {
  const { data, error } = await supabase
    .from("media_albums")
    .select("id, title, album_date, category, gallery_photos!inner(id)")
    .eq("id", id)
    .limit(1, { referencedTable: "gallery_photos" })
    .abortSignal(signal)
    .maybeSingle();
  if (error) throw error;
  return data;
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
