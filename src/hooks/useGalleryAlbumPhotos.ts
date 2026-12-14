import { skipToken, useInfiniteQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const PAGE_SIZE = 36;

export const galleryAlbumPhotosKey = ["gallery-album-photos"] as const;

export function useGalleryAlbumPhotos(albumId: string | null | undefined) {
  return useInfiniteQuery({
    queryKey: [...galleryAlbumPhotosKey, albumId],
    initialPageParam: 0,
    queryFn: albumId === undefined ? skipToken : async ({ pageParam, signal }) => {
      let query = supabase.from("gallery_photos").select("*");
      query = albumId === null ? query.is("album_id", null) : query.eq("album_id", albumId);
      const { data, error } = await query
        .order("created_at")
        .order("id")
        .range(pageParam, pageParam + PAGE_SIZE)
        .abortSignal(signal);
      if (error) throw error;

      return {
        photos: data.slice(0, PAGE_SIZE),
        nextOffset: data.length > PAGE_SIZE ? pageParam + PAGE_SIZE : undefined,
      };
    },
    getNextPageParam: (page) => page.nextOffset,
  });
}
