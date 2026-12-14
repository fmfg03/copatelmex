import { Download } from "lucide-react";
import { useLocation } from "react-router-dom";
import { CONVOCATORIA_PATH, downloadConvocatoria } from "@/lib/downloads";
import { showHomeRegistrationContent } from "@/lib/homeRegistration";

export const FloatingDownload = () => {
  const { pathname } = useLocation();
  const visibleRoutes = new Set(["/", "/tournament-info", "/schedule", "/calendario", "/media", "/contacto"]);

  if (pathname === "/" && !showHomeRegistrationContent) {
    return null;
  }

  if (!visibleRoutes.has(pathname) && !pathname.startsWith("/noticias")) {
    return null;
  }

  return (
    <a
      href={CONVOCATORIA_PATH}
      download
      onClick={downloadConvocatoria}
      className="fixed bottom-8 right-8 z-40 bg-accent hover:bg-accent/90 text-white rounded-full p-4 shadow-2xl hover:scale-110 transition-all duration-300 flex items-center gap-2 group"
    >
      <Download className="w-6 h-6" />
      <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 whitespace-nowrap font-semibold">
        Descargar Convocatoria
      </span>
    </a>
  );
};
