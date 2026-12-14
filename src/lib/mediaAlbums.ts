import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

export const MEDIA_ALBUM_CATEGORIES = [
  { value: "femenil", label: "FEMENIL" },
  { value: "juvenil", label: "JUVENIL" },
  { value: "varonil", label: "VARONIL" },
] as const;

export type MediaAlbumCategory = (typeof MEDIA_ALBUM_CATEGORIES)[number]["value"];

export const formatMediaDate = (date: string) =>
  format(parseISO(date), "d 'de' MMMM 'de' yyyy", { locale: es });
