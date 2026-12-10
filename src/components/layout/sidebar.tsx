"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, BookOpen, Sparkles, ChartNetwork, GraduationCap, Menu,
  LibraryBig, Users, Notebook, ChartColumn, ShieldCheck, Library, Compass,
  ChevronRight, type LucideIcon
} from "lucide-react";
import { useAuthStore, canViewFullDashboard } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useEffect, useId, useState } from "react";

/* ---------- Données de navigation ---------- */

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  roles?: string[];
  limitedView?: { name: string; icon: LucideIcon };
}

interface NavGroup {
  name: string;
  icon: LucideIcon;
  children: NavItem[];
}

type NavEntry = NavItem | NavGroup;

const isGroup = (entry: NavEntry): entry is NavGroup => "children" in entry;

const navEntries: NavEntry[] = [
  {
    name: "Tableau de bord",
    href: "/dashboard",
    icon: LayoutDashboard,
    limitedView: { name: "Statistiques", icon: ChartColumn },
  },
  {
    name: "Administration",
    icon: ShieldCheck,
    children: [
      { name: "Utilisateurs", href: "/users", icon: Users, roles: ["ADMIN"] },
      { name: "Journal d'audit", href: "/audit", icon: Notebook, roles: ["ADMIN"] },
    ],
  },
  {
    name: "Bibliothèque",
    icon: Library,
    children: [
      { name: "Mémoires", href: "/memoires", icon: BookOpen },
      { name: "Modération", href: "/moderation", icon: LibraryBig, roles: ["ADMIN", "DOCUMENTALISTE"] },
    ],
  },
  {
    name: "Exploration",
    icon: Compass,
    children: [
      { name: "Assistant", href: "/assistant", icon: Sparkles },
      { name: "Graphe", href: "/graph", icon: ChartNetwork },
    ],
  },
];

/* Bouton menu (visible mobile only) */
export const MobileMenuButton: React.FC<{ className?: string }> = ({ className }) => {
  const { toggleMobileSidebar } = useUiStore();
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("md:hidden", className)}
      onClick={toggleMobileSidebar}
      aria-label="Ouvrir le menu"
    >
      <Menu className="h-5 w-5" />
    </Button>
  );
};

/* ---------- Lien simple ---------- */

interface NavLinkItemProps {
  item: NavItem;
  isLimited: boolean;
  expanded: boolean;
  pathname: string;
  onNavigate?: () => void;
}

const NavLinkItem: React.FC<NavLinkItemProps> = ({
  item, isLimited, expanded, pathname, onNavigate,
}) => {
  const isActive = pathname.startsWith(item.href);
  const view = isLimited && item.limitedView ? item.limitedView : item;
  const Icon = view.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={!expanded ? view.name : undefined}
      aria-label={view.name}
      className={cn(
        "flex items-center py-1.5 rounded-sm transition-colors font-semibold text-sm",
        expanded ? "px-3" : "justify-center py-2",
        isActive
          ? "bg-primary/7 text-primary"
          : "text-muted-foreground hover:bg-primary/5 hover:text-primary"
      )}
    >
      <Icon className={cn("h-4.5 w-4.5 shrink-0", expanded && "mr-3")} />
      {expanded && <span className="whitespace-nowrap">{view.name}</span>}
    </Link>
  );
};

/* ---------- Groupe dépliable ---------- */

interface NavGroupItemProps {
  group: NavGroup;
  expanded: boolean;
  pathname: string;
  onNavigate?: () => void;
}

const NavGroupItem: React.FC<NavGroupItemProps> = ({
  group, expanded, pathname, onNavigate,
}) => {
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen);
  const panelId = useId();
  const Icon = group.icon;

  const hasActiveChild = group.children.some((c) => pathname.startsWith(c.href));
  const [open, setOpen] = useState(hasActiveChild);

  // Déplie automatiquement le groupe quand on navigue vers l'un de ses liens
  useEffect(() => {
    if (hasActiveChild) setOpen(true);
  }, [hasActiveChild]);

  const handleClick = () => {
    if (!expanded) {
      // Sidebar réduite : pas de place pour les sous-menus,
      // on étend la sidebar et on déplie le groupe.
      setSidebarOpen(true);
      setOpen(true);
      return;
    }
    setOpen((o) => !o);
  };

  // Le parent prend le fond actif seulement si l'enfant actif n'est pas visible
  const showActiveBg = hasActiveChild && (!expanded || !open);

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        title={!expanded ? group.name : undefined}
        aria-label={group.name}
        aria-expanded={expanded ? open : undefined}
        aria-controls={expanded ? panelId : undefined}
        className={cn(
          "flex w-full items-center py-1.5 rounded-sm transition-colors font-semibold text-sm",
          expanded ? "px-3" : "justify-center py-2",
          showActiveBg
            ? "bg-primary/7 text-primary"
            : hasActiveChild
              ? "text-primary hover:bg-primary/5"
              : "text-muted-foreground hover:bg-primary/5 hover:text-primary"
        )}
      >
        <Icon className={cn("h-4.5 w-4.5 shrink-0", expanded && "mr-3")} />
        {expanded && (
          <>
            <span className="whitespace-nowrap">{group.name}</span>
            <ChevronRight
              className={cn(
                "ml-auto h-4 w-4 shrink-0 transition-transform duration-200",
                open && "rotate-90"
              )}
            />
          </>
        )}
      </button>

      <AnimatePresence initial={false}>
        {expanded && open && (
          <motion.div
            id={panelId}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <ul className="mt-1 ml-[21px] space-y-1 border-l pl-3">
              {group.children.map((child) => {
                const isActive = pathname.startsWith(child.href);
                return (
                  <li key={child.href}>
                    <Link
                      href={child.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center rounded-sm px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap",
                        isActive
                          ? "bg-primary/7 text-primary"
                          : "text-muted-foreground hover:bg-primary/5 hover:text-primary"
                      )}
                    >
                      {child.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ---------- Contenu partagé desktop / mobile ---------- */
interface SidebarContentProps {
  expanded: boolean;
  pathname: string;
  onNavigate?: () => void;
}

const SidebarContent: React.FC<SidebarContentProps> = ({
  expanded, pathname, onNavigate,
}) => {
  const { user } = useAuthStore();
  const isLimited = !canViewFullDashboard(user?.role);

  const canSee = (item: NavItem) =>
    !item.roles || (!!user?.role && item.roles.includes(user.role));

  // Filtre par rôle : un groupe vide disparaît, un groupe avec un seul
  // lien visible s'affiche comme un lien simple.
  const visibleEntries = navEntries.flatMap((entry): NavEntry[] => {
    if (!isGroup(entry)) return canSee(entry) ? [entry] : [];
    const children = entry.children.filter(canSee);
    if (children.length === 0) return [];
    if (children.length === 1) return [children[0]];
    return [{ ...entry, children }];
  });

  return (
    <>
      {/* Logo & Brand */}
      <div className={cn("h-16 flex items-center border-b shrink-0", expanded ? "px-6" : "justify-center px-0")}>
        <GraduationCap className={cn("h-6 w-6 text-primary shrink-0", expanded && "mr-3")} />
        {expanded && <span className="font-bold text-lg tracking-tight whitespace-nowrap">Valiha</span>}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-5 px-3 space-y-2 overflow-y-auto overflow-x-hidden">
        {visibleEntries.map((entry) =>
          isGroup(entry) ? (
            <NavGroupItem
              key={entry.name}
              group={entry}
              expanded={expanded}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          ) : (
            <NavLinkItem
              key={entry.href}
              item={entry}
              isLimited={isLimited}
              expanded={expanded}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          )
        )}
      </nav>
    </>
  );
};

/* ---------- Sidebar ---------- */
export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const { isSidebarOpen, isMobileSidebarOpen, setMobileSidebarOpen } = useUiStore();

  // Ferme le drawer à chaque changement de route
  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [pathname, setMobileSidebarOpen]);

  return (
    <>
      {/* Desktop : caché sur mobile */}
      <motion.aside
        initial={false}
        animate={{ width: isSidebarOpen ? 280 : 72 }}
        transition={{ duration: 0.3, ease: "easeInOut" }}
        className="hidden md:flex h-screen border-r flex-col shrink-0 overflow-hidden bg-background"
      >
        <SidebarContent
          expanded={isSidebarOpen}
          pathname={pathname}
        />
      </motion.aside>

      {/* Mobile : drawer en overlay */}
      <AnimatePresence>
        {isMobileSidebarOpen && (
          <>
            <motion.div
              key="backdrop"
              className="fixed inset-0 z-40 bg-black/50 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              key="drawer"
              className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r bg-background md:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
            >
              <SidebarContent
                expanded
                pathname={pathname}
                onNavigate={() => setMobileSidebarOpen(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};