alter table public.gallery_photos
  add column is_national_phase boolean not null default false;

alter table public.featured_videos
  add column is_national_phase boolean not null default false;
