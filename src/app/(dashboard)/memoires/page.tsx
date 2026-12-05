"use client";

import { useState, useEffect, useRef } from "react";
import { Search, ListCheck, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { memoireService } from "@/services/memoire.service";
import { Memoire } from "@/types/memoire";
import { MemoireCard } from "@/components/memoires/memoire-card";
import { SubmitMemoireModal } from "@/components/memoires/submit-memoire-modal";
import { MemoireDetailModal } from "@/components/memoires/memoire-detail-modal";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";

/* -------------------------------------------------------------------------- */
/*  Saut vers un numéro de page                                               */
/* -------------------------------------------------------------------------- */

function PageJump({
  totalPages,
  onJump,
}: {
  totalPages: number;
  onJump: (page: number) => void;
}) {
  const [value, setValue] = useState("");

  // Entrée (PC / clavier mobile) et bouton "Aller" déclenchent le même submit.
  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const n = parseInt(value, 10);
    if (Number.isNaN(n) || n < 1 || n > totalPages) {
      toast.error(`Entrez un numéro de page entre 1 et ${totalPages}`);
      return;
    }
    onJump(n);
    setValue("");
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <Input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        enterKeyHint="go"
        aria-label="Numéro de page"
        placeholder="N° de page"
        className="w-28 text-center"
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
      />
      <Button type="submit" variant="outline" disabled={value === ""}>
        Aller
      </Button>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default function MemoiresPage() {
  const [memoires, setMemoires] = useState<Memoire[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // `searchQuery` = ce qui est tapé ; `appliedQuery` = ce qui est réellement recherché
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedMemoireId, setSelectedMemoireId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [mode, setMode] = useState<"any" | "all">("any");

  const stickyRef = useRef<HTMLDivElement>(null); // en-tête + recherche (fixes)
  const listTopRef = useRef<HTMLDivElement>(null); // début de la grille

  /* ----------------------------- Chargement data ---------------------------- */

  // Un seul point d'entrée pour les requêtes : pas de double appel,
  // et une réponse périmée ne peut pas écraser une plus récente.
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    (async () => {
      try {
        const response = await memoireService.search({
          q: appliedQuery,
          mode,
          page,
        });
        if (cancelled) return;
        setMemoires(response.data ?? []);
        setTotalPages(response.meta?.totalPages ?? 1);
      } catch (err) {
        if (cancelled) return;
        console.error("search memoires:", err);
        toast.error("Erreur lors de la récupération des mémoires");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [appliedQuery, mode, page, refreshKey]);

  /* -------------------------------- Actions --------------------------------- */

  const handleSearch = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAppliedQuery(searchQuery.trim());
    setPage(1);
    setRefreshKey((k) => k + 1); // permet de relancer la même recherche
  };

  const handleModeChange = (newMode: "any" | "all") => {
    setMode(newMode);
    setPage(1); // un changement de filtre repart de la page 1
  };

  const goToPage = (n: number) => {
    setPage(Math.min(Math.max(1, n), totalPages));

    // On remonte au début de la grille, juste sous l'en-tête fixe
    // (sinon le haut de la grille passerait derrière lui).
    const list = listTopRef.current;
    if (!list) return;
    list.style.scrollMarginTop = `${stickyRef.current?.offsetHeight ?? 0}px`;
    list.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isInitialLoading = isLoading && memoires.length === 0;

  /* --------------------------------- Rendu ---------------------------------- */

  return (
    <div>
      {/*
        En-tête + recherche : collés en haut, seules les cartes défilent.
        -mt-6 / pt-6 : l'en-tête garde un peu d'air en haut une fois collé, sans bouger au repos.
        before:... : prolonge le fond vers le haut pour masquer les cartes dans la bande de padding
        située au-dessus du bloc (la zone de défilement la clippe, rien ne déborde sur le header).
        bg-background (x2) : à adapter si le fond de la page est d'une autre couleur.
      */}
      <div
        ref={stickyRef}
        className="sticky top-0 z-20 -mt-6 space-y-6 bg-background pt-6 pb-6 before:absolute before:inset-x-0 before:bottom-full before:h-20 before:bg-background before:content-['']"
      >
        {/* Header & Actions */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight">Mémoires</h1>
            <p className="text-muted-foreground text-sm">
              Consultez et recherchez parmi la base de connaissances.
            </p>
          </div>
          <Button size="lg" className="px-3" onClick={() => setIsModalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Soumettre un mémoire
          </Button>
        </div>

        {/* Barre de Recherche et Filtres */}
        <form onSubmit={handleSearch} role="search" className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              enterKeyHint="search"
              placeholder="Rechercher par mots-clés (ex: intelligence artificielle)..."
              className="pl-9 py-4.5 w-full"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              className="py-4.5"
              aria-label={
                mode === "any"
                  ? "Filtre : contient un des mots"
                  : "Filtre : contient tous les mots"
              }
              render={<Button variant="outline" className="shrink-0" type="button" />}
            >
              <ListCheck className="h-4 w-4 sm:mr-2" />
              {/* Libellé court sur mobile pour ne pas déborder */}
              <span className="sm:hidden">{mode === "any" ? "Un mot" : "Tous"}</span>
              <span className="hidden sm:inline">
                {mode === "any" ? "Contient un des mots" : "Contient tous les mots"}
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleModeChange("any")}>
                Contient au moins un mot (Any)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleModeChange("all")}>
                Contient tous les mots (All)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="submit"
            size="lg"
            variant="outline"
            disabled={isLoading}
            aria-label="Rechercher"
            className="px-4 sm:px-5"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin sm:mr-2" />
            ) : (
              <Search className="h-4 w-4 sm:mr-2" />
            )}
            <span className="hidden sm:inline">Rechercher</span>
          </Button>
        </form>
      </div>

      {/* Grille de Mémoires */}
      <div ref={listTopRef}>
        {isInitialLoading ? (
          <div className="flex justify-center items-center py-24">
            <Spinner className="h-6 w-6 text-primary" />
          </div>
        ) : memoires.length === 0 ? (
          <div className="text-center py-24 border rounded-md">
            <p className="text-muted-foreground">
              Aucun mémoire trouvé correspondant à vos critères.
            </p>
          </div>
        ) : (
          <>
            {/* On garde la grille pendant un changement de page (simple atténuation)
                pour que le scroll ne saute pas */}
            <div
              aria-busy={isLoading}
              className={`grid gap-6 sm:grid-cols-2 lg:grid-cols-3 mt-7 transition-opacity duration-200 ${
                isLoading ? "opacity-50 pointer-events-none" : ""
              }`}
            >
              {memoires.map((m) => (
                <MemoireCard
                  key={m.id}
                  memoire={m}
                  onClick={() => {
                    setSelectedMemoireId(m.id);
                    setIsDetailOpen(true);
                  }}
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => goToPage(page - 1)}
                    disabled={page === 1 || isLoading}
                  >
                    Précédent
                  </Button>
                  <div className="flex items-center px-3 text-sm whitespace-nowrap">
                    Page {page} sur {totalPages}
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => goToPage(page + 1)}
                    disabled={page === totalPages || isLoading}
                  >
                    Suivant
                  </Button>
                </div>

                <PageJump totalPages={totalPages} onJump={goToPage} />
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal de Soumission */}
      <SubmitMemoireModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          setSearchQuery("");
          setAppliedQuery("");
          setPage(1);
          setRefreshKey((k) => k + 1);
        }}
      />

      {/* Modal de Détails / Consultation */}
      <MemoireDetailModal
        memoireId={selectedMemoireId}
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedMemoireId(null);
        }}
      />
    </div>
  );
}