-- Run only on the fresh database created by run-media-albums-db.sh.
\ir state-champions-fixture.sql

CREATE TABLE public.categories (
  id uuid PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE public.gallery_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  image_url text NOT NULL,
  category_id uuid REFERENCES public.categories(id),
  photo_date date NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.gallery_photos ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.gallery_photos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.gallery_photos TO authenticated;
CREATE POLICY "Anyone can view gallery photos"
  ON public.gallery_photos FOR SELECT USING (true);
CREATE POLICY "Admins can insert gallery photos"
  ON public.gallery_photos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can update gallery photos"
  ON public.gallery_photos FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Admins can delete gallery photos"
  ON public.gallery_photos FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

INSERT INTO public.categories(id, name)
VALUES ('00000000-0000-4000-8000-000000000001', 'Femenil 2012');
INSERT INTO public.gallery_photos(id, title, description, image_url, category_id, photo_date, created_at)
VALUES (
  '00000000-0000-4000-8000-000000000002', 'Foto de archivo', 'Descripción previa',
  'https://example.invalid/archivo.jpg', '00000000-0000-4000-8000-000000000001',
  '2025-11-28', '2025-11-29T00:00:00Z'
);
CREATE TEMP TABLE old_gallery_photos AS SELECT * FROM public.gallery_photos;

-- Simulate server defaults that otherwise grant write access to new tables.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
\ir ../supabase/migrations/20261130120000_media_albums.sql

BEGIN;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.gallery_photos) <> 1 OR NOT EXISTS (
    SELECT 1
    FROM public.gallery_photos AS photo
    JOIN old_gallery_photos AS old ON old.id = photo.id
    WHERE photo.album_id IS NULL AND to_jsonb(photo) - 'album_id' = to_jsonb(old)
  ) THEN
    RAISE EXCEPTION 'Migration changed the legacy photo';
  END IF;
END $$;

INSERT INTO auth.users(id) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
INSERT INTO public.user_roles(user_id, role) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'moderator');

SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SET LOCAL ROLE authenticated;
INSERT INTO public.media_albums(id, category, title, album_date) VALUES
  ('00000000-0000-4000-8000-000000000003', 'femenil', 'Recepción de equipos', '2026-11-29'),
  ('00000000-0000-4000-8000-000000000004', 'femenil', 'Jornada 1', '2026-11-30'),
  ('00000000-0000-4000-8000-000000000005', 'femenil', 'Convivencia', '2026-11-30'),
  ('00000000-0000-4000-8000-000000000006', 'juvenil', 'Jornada 1', '2026-11-30')
ON CONFLICT (id) DO NOTHING;

-- A retry keeps the original album even if the first response was lost.
INSERT INTO public.media_albums(id, category, title, album_date)
VALUES ('00000000-0000-4000-8000-000000000004', 'femenil', 'Otro nombre', '2026-11-30')
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF (SELECT count(*) FROM public.media_albums) <> 4 OR NOT EXISTS (
    SELECT 1 FROM public.media_albums
    WHERE id = '00000000-0000-4000-8000-000000000004' AND title = 'Jornada 1'
  ) THEN
    RAISE EXCEPTION 'Admin cannot read empty albums or retry changed an album';
  END IF;

  BEGIN
    INSERT INTO public.media_albums(category, title, album_date)
    VALUES ('femenil 2012', 'Jornada 1', '2026-11-30');
    RAISE EXCEPTION 'Sports age category accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.media_albums(category, title, album_date)
    VALUES ('femenil', U&'\00A0\0009', '2026-11-30');
    RAISE EXCEPTION 'Whitespace-only title accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.media_albums(category, title, album_date)
    VALUES ('femenil', ' Jornada 1', '2026-11-30');
    RAISE EXCEPTION 'Untrimmed title accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.media_albums(category, title, album_date)
    VALUES ('femenil', 'Jornada 1', NULL);
    RAISE EXCEPTION 'Missing date accepted';
  EXCEPTION WHEN not_null_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.media_albums(category, title, album_date)
    VALUES ('femenil', 'Jornada 1', 'infinity');
    RAISE EXCEPTION 'Infinite date accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    UPDATE public.media_albums SET title = 'Edición';
    RAISE EXCEPTION 'Admin can update album metadata';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  BEGIN
    DELETE FROM public.media_albums;
    RAISE EXCEPTION 'Admin can delete albums';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  BEGIN
    INSERT INTO public.gallery_photos(title, image_url, photo_date, album_id)
    VALUES ('Foto sin álbum real', 'https://example.invalid/error.jpg', '2026-11-30',
            '00000000-0000-4000-8000-000000000099');
    RAISE EXCEPTION 'Photo accepted a nonexistent album';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;

INSERT INTO public.media_albums(category, title, album_date)
VALUES ('varonil', 'Jornada 1', '2026-11-30')
RETURNING id AS varonil_album_id \gset

RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.media_albums)
    OR NOT EXISTS (SELECT 1 FROM public.gallery_photos WHERE title = 'Foto de archivo') THEN
    RAISE EXCEPTION 'An empty album leaked or the legacy photo is hidden';
  END IF;
  BEGIN
    INSERT INTO public.media_albums(category, title, album_date)
    VALUES ('femenil', 'Jornada 2', '2026-12-01');
    RAISE EXCEPTION 'Anonymous user can create albums';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
INSERT INTO public.gallery_photos(id, title, image_url, photo_date, album_id) VALUES
  ('00000000-0000-4000-8000-000000000007', 'Primera foto', 'https://example.invalid/primera.jpg',
   '2026-11-29', '00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000008', 'Foto de la jornada', 'https://example.invalid/jornada.jpg',
   '2026-11-30', '00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000009', 'Foto varonil', 'https://example.invalid/varonil.jpg',
   '2026-11-30', :'varonil_album_id')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.gallery_photos(id, title, image_url, photo_date, album_id)
VALUES ('00000000-0000-4000-8000-000000000008', 'Otro título', 'https://example.invalid/jornada.jpg',
        '2026-11-30', '00000000-0000-4000-8000-000000000004')
ON CONFLICT (id) DO NOTHING;

RESET ROLE;
SET LOCAL ROLE anon;
DO $$
DECLARE albums text[];
BEGIN
  SELECT array_agg(title ORDER BY album_date DESC, created_at DESC, id) INTO albums
  FROM public.media_albums WHERE category = 'femenil';
  IF albums IS DISTINCT FROM ARRAY['Jornada 1', 'Recepción de equipos']
    OR (SELECT count(*) FROM public.media_albums) <> 3 THEN
    RAISE EXCEPTION 'Anonymous album list includes empty albums or omits albums containing photos';
  END IF;

  IF (
    SELECT array_agg(photo.title ORDER BY photo.id)
    FROM public.gallery_photos AS photo
    JOIN public.media_albums AS album ON album.id = photo.album_id
    WHERE album.category = 'varonil'
  ) IS DISTINCT FROM ARRAY['Foto varonil'] THEN
    RAISE EXCEPTION 'Public photo was not linked to the expected category';
  END IF;

  IF (
    SELECT array_agg(title)
    FROM public.gallery_photos
    WHERE album_id = '00000000-0000-4000-8000-000000000004'
  ) IS DISTINCT FROM ARRAY['Foto de la jornada'] THEN
    RAISE EXCEPTION 'An upload retry duplicated or changed a photo';
  END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
DECLARE user_id uuid;
BEGIN
  FOREACH user_id IN ARRAY ARRAY[
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid
  ] LOOP
    PERFORM set_config('request.jwt.claim.sub', user_id::text, true);
    IF (SELECT count(*) FROM public.media_albums) <> 3 THEN
      RAISE EXCEPTION 'A non-admin album list differs from the anonymous list';
    END IF;
    BEGIN
      INSERT INTO public.media_albums(category, title, album_date)
      VALUES ('femenil', 'Jornada 2', '2026-12-01');
      RAISE EXCEPTION 'Non-admin can create albums';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN
      INSERT INTO public.gallery_photos(title, image_url, photo_date, album_id)
      VALUES ('Foto no autorizada', 'https://example.invalid/error.jpg', '2026-11-30',
              '00000000-0000-4000-8000-000000000004');
      RAISE EXCEPTION 'Non-admin can add photos';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
END $$;

RESET ROLE;
DO $$ BEGIN
  BEGIN
    DELETE FROM public.media_albums WHERE id = '00000000-0000-4000-8000-000000000004';
    RAISE EXCEPTION 'Deleting an album removed or detached its photo';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;

SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
SET LOCAL ROLE authenticated;
DELETE FROM public.gallery_photos WHERE id = '00000000-0000-4000-8000-000000000008';
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM public.media_albums WHERE id = '00000000-0000-4000-8000-000000000004'
  ) THEN
    RAISE EXCEPTION 'Album stayed public after its last photo was deleted';
  END IF;
END $$;

ROLLBACK;
