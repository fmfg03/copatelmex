import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, User, Users, ChevronDown, Shield, Key } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useToast } from "@/hooks/use-toast";
import { showHomeRegistrationContent } from "@/lib/homeRegistration";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import copaTelmexLogo from "@/assets/copa-telmex-logo.png";
import fundacionLogo from "@/assets/fundacion-telmex-logo-white.png";

const nationalResultsPath = "/schedule?fase=nacional";

export const Navbar = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const showRegistrationButton = pathname !== "/" || showHomeRegistrationContent;
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const desktopVisibility = user ? "hidden 2xl:flex" : "hidden min-[1400px]:flex";
  const compactVisibility = user ? "2xl:hidden" : "min-[1400px]:hidden";

  const handleChangePassword = async () => {
    if (!user?.email) return;
    
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    
    if (error) {
      toast({
        title: "Error",
        description: "No se pudo enviar el correo de cambio de contraseña",
        variant: "destructive",
      });
    } else {
      toast({
        title: "Correo enviado",
        description: "Revisa tu bandeja de entrada para cambiar tu contraseña",
      });
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        checkAdminRole(session.user.id);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        setTimeout(() => checkAdminRole(session.user.id), 0);
      } else {
        setIsAdmin(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const checkAdminRole = async (userId: string) => {
    const { data } = await supabase.rpc('has_role', { _user_id: userId, _role: 'admin' });
    setIsAdmin(data === true);
  };

  const navLinks = [
    { name: "Inicio", href: "/", disabled: false },
    { name: "Información", href: "/tournament-info", disabled: false },
    { name: "Reglamento", href: "/reglamento-lineamientos-ctt-2026.pdf", disabled: false, newTab: true },
    { name: "Calendario", href: "/calendario", disabled: false },
    { name: "Fase Nacional", href: nationalResultsPath, disabled: false },
    { name: "Multimedia", href: "/media", disabled: false },
    { name: "Noticias", href: "/noticias", disabled: false },
    { name: "Contacto", href: "/contacto", disabled: false },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-secondary dark:bg-secondary/95 shadow-md border-b border-transparent dark:border-border backdrop-blur-sm">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between gap-3 h-20">
          {/* Logo */}
          <div className="flex items-center flex-shrink-0">
            <img 
              src={copaTelmexLogo} 
              alt="Copa Telmex Telcel"
              title="Copa Telmex Telcel"
              fetchPriority="high"
              width="64"
              height="64"
              className="h-12 sm:h-14 md:h-16 w-auto object-contain"
            />
          </div>

          {/* Desktop Navigation */}
          <div className={`${desktopVisibility} items-center gap-1 min-w-0 flex-1 justify-center`}>
            {navLinks.map((link) => (
              <div key={link.name} className="relative group">
                <a
                  href={link.disabled ? "#" : link.href}
                  target={link.newTab && !link.disabled ? "_blank" : undefined}
                  rel={link.newTab && !link.disabled ? "noopener noreferrer" : undefined}
                  onClick={(e) => {
                    if (link.disabled) {
                      e.preventDefault();
                      return;
                    }
                    if (link.href === "/") {
                      e.preventDefault();
                      navigate("/");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    } else if (link.href.startsWith("/#")) {
                      e.preventDefault();
                      navigate("/");
                      setTimeout(() => {
                        const element = document.querySelector(link.href.substring(1));
                        element?.scrollIntoView({ behavior: "smooth" });
                      }, 100);
                    } else if (link.href === nationalResultsPath || link.href === "/tournament-info" || link.href === "/schedule" || link.href === "/contacto" || link.href === "/calendario" || link.href === "/media" || link.href === "/noticias") {
                      e.preventDefault();
                      navigate(link.href);
                    }
                  }}
                  className={`px-2 2xl:px-3 py-2 whitespace-nowrap text-white rounded-lg transition-all duration-fast font-semibold text-sm tracking-wide ${
                    link.disabled 
                      ? "cursor-not-allowed opacity-60" 
                      : "hover:text-primary"
                  }`}
                >
                  <span className={link.disabled ? "group-hover:hidden" : ""}>
                    {link.name}
                  </span>
                  {link.disabled && (
                    <span className="hidden group-hover:inline">
                      PRÓXIMAMENTE
                    </span>
                  )}
                </a>
              </div>
            ))}
          </div>

          {/* User Menu */}
          <div className={`${desktopVisibility} items-center gap-2 shrink-0`}>
            {showRegistrationButton && (
              <Button
                onClick={() => navigate("/inscripcion")}
                className="bg-white text-secondary hover:bg-white/90 font-bold"
              >
                Quiero inscribir a mi equipo
              </Button>
            )}
            <ThemeToggle />
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                   <Button
                    variant="outline"
                    className="text-white bg-white/10 hover:bg-primary hover:text-white border-white/30 max-w-[180px]"
                  >
                    <User className="w-4 h-4 mr-2 shrink-0" />
                    <span className="truncate">
                      ¡Hola, {user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0]}!
                    </span>
                    <ChevronDown className="w-4 h-4 ml-2 shrink-0" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-popover">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium">{user.user_metadata?.full_name || 'Usuario'}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/my-teams")} className="cursor-pointer">
                    <Users className="w-4 h-4 mr-2" />
                    Mis Equipos
                  </DropdownMenuItem>
                  {isAdmin && (
                    <DropdownMenuItem onClick={() => navigate("/admin")} className="cursor-pointer">
                      <Shield className="w-4 h-4 mr-2" />
                      Panel de Administrador
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={handleChangePassword} className="cursor-pointer">
                    <Key className="w-4 h-4 mr-2" />
                    Cambiar Contraseña
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={async () => {
                      await supabase.auth.signOut();
                      navigate("/");
                    }}
                    className="cursor-pointer text-destructive focus:text-destructive"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Cerrar Sesión
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <img 
              src={fundacionLogo} 
              alt="Fundación Telmex, A.C."
              title="Fundación Telmex, A.C."
              width="120"
              height="40"
              className="h-8 2xl:h-10 w-auto object-contain shrink-0"
            />
          </div>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setIsOpen(!isOpen)}
            aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isOpen}
            className={`${compactVisibility} p-2 text-white hover:text-primary rounded-lg transition-colors`}
          >
            {isOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {/* Mobile Menu */}
        {isOpen && (
          <div className={`${compactVisibility} pb-4 animate-accordion-down`}>
            <div className="flex flex-col space-y-2">
              {navLinks.map((link) => (
                <div key={link.name} className="relative group">
                  <a
                    href={link.disabled ? "#" : link.href}
                    target={link.newTab && !link.disabled ? "_blank" : undefined}
                    rel={link.newTab && !link.disabled ? "noopener noreferrer" : undefined}
                    onClick={(e) => {
                      if (link.disabled) {
                        e.preventDefault();
                        return;
                      }
                      setIsOpen(false);
                      if (link.href === "/") {
                        e.preventDefault();
                        navigate("/");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      } else if (link.href.startsWith("/#")) {
                        e.preventDefault();
                        navigate("/");
                        setTimeout(() => {
                          const element = document.querySelector(link.href.substring(1));
                          element?.scrollIntoView({ behavior: "smooth" });
                        }, 100);
                      } else if (link.href === nationalResultsPath || link.href === "/tournament-info" || link.href === "/schedule" || link.href === "/contacto" || link.href === "/calendario" || link.href === "/media" || link.href === "/noticias") {
                        e.preventDefault();
                        navigate(link.href);
                      }
                    }}
                    className={`px-4 py-3 text-white rounded-lg transition-colors font-medium block ${
                      link.disabled 
                        ? "cursor-not-allowed opacity-60" 
                        : "hover:text-primary"
                    }`}
                  >
                    <span className={link.disabled ? "group-hover:hidden" : ""}>
                      {link.name}
                    </span>
                    {link.disabled && (
                      <span className="hidden group-hover:inline">
                        PRÓXIMAMENTE
                      </span>
                    )}
                  </a>
                </div>
              ))}
              {showRegistrationButton && (
                <div className="px-4 py-2">
                  <Button
                    onClick={() => {
                      setIsOpen(false);
                      navigate("/inscripcion");
                    }}
                    className="w-full bg-white text-secondary hover:bg-white/90 font-bold"
                  >
                    Quiero inscribir a mi equipo
                  </Button>
                </div>
              )}
              <div className="px-4 py-2">
                <ThemeToggle />
              </div>
              <div className="flex justify-center py-2">
                <img 
                  src={fundacionLogo} 
                  alt="Fundación Telmex, A.C."
                  title="Fundación Telmex, A.C."
                  width="120"
                  height="40"
                  className="h-10 w-auto object-contain"
                />
              </div>
              {user && (
                <>
                  <div className="px-4 py-2 text-white font-medium border-t border-white/20 mt-2 pt-4">
                    <div className="flex items-center">
                      <User className="w-4 h-4 mr-2" />
                      ¡Hola, {user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0]}!
                    </div>
                    <p className="text-xs text-white/70 mt-1">{user.email}</p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsOpen(false);
                      navigate("/my-teams");
                    }}
                    className="w-full"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Mis Equipos
                  </Button>
                  {isAdmin && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setIsOpen(false);
                        navigate("/admin");
                      }}
                      className="w-full"
                    >
                      <Shield className="w-4 h-4 mr-2" />
                      Panel de Administrador
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsOpen(false);
                      handleChangePassword();
                    }}
                    className="w-full"
                  >
                    <Key className="w-4 h-4 mr-2" />
                    Cambiar Contraseña
                  </Button>
                </>
              )}
              {user && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    await supabase.auth.signOut();
                    setIsOpen(false);
                    navigate("/");
                  }}
                  className="w-full text-destructive hover:text-destructive"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Cerrar Sesión
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};
