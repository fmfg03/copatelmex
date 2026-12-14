\set ON_ERROR_STOP on

insert into public.gallery_photos (title, image_url, photo_date)
values ('Foto previa', '/foto.png', '2026-11-29');
insert into public.featured_videos (title, video_url)
values ('Video previo', '/video.mp4');

\ir ../supabase/migrations/20261201120000_national_phase_multimedia.sql

insert into public.gallery_photos (title, image_url, photo_date)
values ('Foto nueva', '/nueva.png', '2026-11-30');
insert into public.featured_videos (title, video_url)
values ('Video nuevo', '/nuevo.mp4');

set role anon;
do $$
begin
  if (select count(*) from public.gallery_photos where not is_national_phase) <> 2
    or (select count(*) from public.featured_videos where not is_national_phase) <> 2
  then
    raise exception 'Existing rows and default inserts must remain publicly visible and unmarked';
  end if;
  update public.gallery_photos set is_national_phase = true;
  if found then raise exception 'Anonymous photo write succeeded'; end if;
  update public.featured_videos set is_national_phase = true;
  if found then raise exception 'Anonymous video write succeeded'; end if;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.role = 'moderator';
do $$
begin
  update public.gallery_photos set is_national_phase = true;
  if found then raise exception 'Moderator photo write succeeded'; end if;
  update public.featured_videos set is_national_phase = true;
  if found then raise exception 'Moderator video write succeeded'; end if;
end $$;

set request.jwt.claim.role = 'admin';
update public.gallery_photos set is_national_phase = true where title = 'Foto previa';
update public.featured_videos set is_national_phase = true where title = 'Video nuevo';

do $$
begin
  begin
    update public.gallery_photos set is_national_phase = null where title = 'Foto previa';
    raise exception 'Null photo phase accepted';
  exception when not_null_violation then null;
  end;
  begin
    update public.featured_videos set is_national_phase = null where title = 'Video nuevo';
    raise exception 'Null video phase accepted';
  exception when not_null_violation then null;
  end;
end $$;
reset role;

set role anon;
do $$
begin
  if (select array_agg(title) from public.gallery_photos where is_national_phase) is distinct from array['Foto previa']
    or (select array_agg(title) from public.featured_videos where is_national_phase) is distinct from array['Video nuevo']
  then
    raise exception 'Public phase filters must return exactly the records marked by the admin';
  end if;
end $$;
reset role;

set role authenticated;
update public.gallery_photos set is_national_phase = false where title = 'Foto previa';
update public.featured_videos set is_national_phase = false where title = 'Video nuevo';
reset role;

set role anon;
do $$
begin
  if exists (select from public.gallery_photos where is_national_phase)
    or exists (select from public.featured_videos where is_national_phase)
  then
    raise exception 'Unmarked content still appears in public phase filters';
  end if;
end $$;
