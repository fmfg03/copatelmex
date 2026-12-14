BEGIN;

CREATE TABLE public.media_albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('femenil', 'juvenil', 'varonil')),
  title text NOT NULL CHECK (
    title <> ''
    AND title = btrim(title, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
  ),
  album_date date NOT NULL CHECK (isfinite(album_date)),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gallery_photos
  ADD COLUMN album_id uuid REFERENCES public.media_albums(id) ON DELETE RESTRICT;

CREATE INDEX media_albums_category_date_idx
  ON public.media_albums (category, album_date DESC, created_at DESC, id);

CREATE INDEX gallery_photos_album_idx
  ON public.gallery_photos (album_id, created_at, id)
  WHERE album_id IS NOT NULL;

ALTER TABLE public.media_albums ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_albums FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.media_albums TO anon, authenticated;
GRANT INSERT ON public.media_albums TO authenticated;

CREATE POLICY "Public reads albums with photos"
  ON public.media_albums FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.gallery_photos
      WHERE gallery_photos.album_id = media_albums.id
    )
  );

CREATE POLICY "Admins read all albums"
  ON public.media_albums FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE POLICY "Admins create albums"
  ON public.media_albums FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

COMMIT;
