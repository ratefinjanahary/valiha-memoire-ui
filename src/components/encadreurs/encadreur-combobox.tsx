"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { encadreurService } from "@/services/encadreur.service";
import type { EncadreurListItem, EncadreurOption } from "@/types/memoire";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;

export const formatEncadreur = (e: EncadreurOption) =>
  [e.titre, e.prenom, e.nom].filter(Boolean).join(" ");

// On ne garde que le strict nécessaire dans la valeur du formulaire
const toOption = (e: EncadreurOption): EncadreurOption => ({
  id: e.id,
  nom: e.nom,
  prenom: e.prenom,
  titre: e.titre ?? null,
});

const EMPTY_DRAFT = { nom: "", prenom: "", titre: "", email: "" };

interface EncadreurComboboxProps {
  id?: string;
  /** Les objets complets (pas seulement les ids) : une sélection peut ne pas figurer dans la page chargée. */
  value: EncadreurOption[];
  onChange: (value: EncadreurOption[]) => void;
  onBlur?: () => void;
  /** Nombre max d'encadreurs sélectionnables. `1` = sélection unique (le nouveau choix remplace l'ancien). */
  max?: number;
  /** Encadreurs à ne pas proposer (ex. ceux déjà choisis dans un autre champ) */
  excludeIds?: string[];
  placeholder?: string;
  disabled?: boolean;
}

/**
 * ComboBox d'encadreurs : même fonctionnement que UniversiteCombobox
 * (Popover + Command, recherche serveur avec debounce, scroll infini),
 * avec en plus la sélection multiple (chips) et la création d'un encadreur
 * sans quitter le formulaire.
 */
export function EncadreurCombobox({
  id,
  value,
  onChange,
  onBlur,
  max = 5,
  excludeIds = [],
  placeholder = "Sélectionnez...",
  disabled,
}: EncadreurComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(""); // texte saisi
  const [query, setQuery] = useState({ q: "", page: 1 }); // ce qui est réellement interrogé
  const [items, setItems] = useState<EncadreurListItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const [creating, setCreating] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const isSingle = max === 1;
  const isFull = !isSingle && value.length >= max;
  const selectedIds = new Set(value.map((v) => v.id));
  const hidden = new Set(excludeIds);
  const visibleItems = items.filter((e) => !hidden.has(e.id));

  // Debounce : la saisie ne déclenche une requête qu'après une courte pause, et repart à la page 1
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = search.trim();
      setQuery((prev) => (prev.q === q ? prev : { q, page: 1 }));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  // Chargement : page 1 remplace la liste, les pages suivantes s'y ajoutent
  useEffect(() => {
    if (!open) return;
    let cancelled = false; // ignore les réponses d'une requête devenue obsolète
    setLoading(true);
    setError(false);

    encadreurService
      .search({ q: query.q, page: query.page, limit: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        if (!Array.isArray(res?.data) || !res?.meta) {
          throw new Error(`Format de réponse inattendu, reçu : ${JSON.stringify(res)?.slice(0, 300)}`);
        }
        const rows = res.data;
        setItems((prev) => (query.page === 1 ? rows : [...prev, ...rows]));
        setHasMore(res.meta.page < res.meta.totalPages);
      })
      .catch((err) => {
        console.error("EncadreurCombobox :", err);
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, query]);

  // Scroll infini : quand le repère en bas de liste devient visible, on charge la page suivante
  useEffect(() => {
    const el = sentinelRef.current;
    if (!open || !el || !hasMore || loading) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setQuery((prev) => ({ ...prev, page: prev.page + 1 }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, hasMore, loading, items.length]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setSearch("");
      setQuery({ q: "", page: 1 });
      setItems([]); // évite d'afficher une ancienne liste à la réouverture
      onBlur?.();
    }
  };

  const handleSelect = (e: EncadreurListItem) => {
    // Sélection unique : le nouveau choix remplace l'ancien et ferme la liste
    if (isSingle) {
      onChange([toOption(e)]);
      handleOpenChange(false);
      return;
    }
    // Sélection multiple : on coche / décoche, la liste reste ouverte
    if (selectedIds.has(e.id)) {
      onChange(value.filter((v) => v.id !== e.id));
      return;
    }
    if (isFull) {
      toast.error(`${max} encadreurs maximum`);
      return;
    }
    onChange([...value, toOption(e)]);
  };

  const handleRemove = (encadreurId: string) => {
    onChange(value.filter((v) => v.id !== encadreurId));
  };

  const openCreation = () => {
    handleOpenChange(false);
    setCreating(true);
  };

  // Création inline (hors popup : évite tout conflit de focus avec la liste)
  const emailTrimmed = draft.email.trim();
  const emailOk = !emailTrimmed || /^\S+@\S+\.\S+$/.test(emailTrimmed);
  const canCreate = draft.nom.trim().length >= 2 && draft.prenom.trim().length >= 2 && emailOk;

  const handleCreate = async () => {
    if (!canCreate || isCreating) return;
    setIsCreating(true);
    try {
      const created = await encadreurService.create({
        nom: draft.nom.trim(),
        prenom: draft.prenom.trim(),
        titre: draft.titre.trim() || undefined,
        email: emailTrimmed || undefined,
      });
      toast.success(`${formatEncadreur(created)} ajouté`);
      onChange(isSingle ? [toOption(created)] : [...value, toOption(created)]);
      setDraft(EMPTY_DRAFT);
      setCreating(false);
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de la création de l'encadreur");
    } finally {
      setIsCreating(false);
    }
  };

  // Libellé du bouton déclencheur
  const triggerLabel = isSingle
    ? value[0]
      ? formatEncadreur(value[0])
      : null
    : isFull
      ? `Maximum atteint (${max})`
      : value.length > 0
        ? `${value.length} sélectionné${value.length > 1 ? "s" : ""} sur ${max}`
        : null;

  return (
    <div
      className="space-y-2"
      // Entrée dans un champ texte ne doit jamais soumettre le formulaire parent
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
    >
      {/* `modal` : sans cela, la molette ne fait pas défiler la liste quand le Popover est dans un Dialog */}
      <Popover open={open} onOpenChange={handleOpenChange} modal>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled}
              className="w-full min-w-0 justify-between font-normal"
            >
              {triggerLabel ? (
                <span className="truncate">{triggerLabel}</span>
              ) : (
                <span className="text-muted-foreground">{placeholder}</span>
              )}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          }
        />

        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          {/* Le filtrage est fait par le serveur : on désactive celui de cmdk */}
          <Command shouldFilter={false}>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder="Rechercher par nom, prénom ou titre..."
            />
            <CommandList>
              {visibleItems.length > 0 && (
                <CommandGroup>
                  {visibleItems.map((e) => {
                    const selected = selectedIds.has(e.id);
                    return (
                      <CommandItem
                        key={e.id}
                        value={e.id}
                        disabled={!isSingle && isFull && !selected}
                        onSelect={() => handleSelect(e)}
                      >
                        <span className="min-w-0 flex-1 truncate">{formatEncadreur(e)}</span>
                        {e.nbMemoiresEncadres !== undefined && (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {e.nbMemoiresAuteur ? "auteur · " : ""}
                            {e.nbMemoiresEncadres} encadré{e.nbMemoiresEncadres > 1 ? "s" : ""}
                          </span>
                        )}
                        <Check
                          className={cn("h-4 w-4 shrink-0", selected ? "opacity-100" : "opacity-0")}
                        />
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {hasMore && <div ref={sentinelRef} className="h-px" aria-hidden />}

              {loading && (
                <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Chargement...
                </div>
              )}

              {!loading && error && (
                <div className="py-6 text-center text-sm text-destructive">
                  Impossible de charger les encadreurs.
                </div>
              )}

              {!loading && !error && visibleItems.length === 0 && (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Aucun encadreur trouvé.
                </div>
              )}
            </CommandList>

            {/* Toujours visible, même quand la liste défile ou est vide */}
            {!isFull && (
              <div className="border-t p-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-primary"
                  onClick={openCreation}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Nouvel encadreur
                </Button>
              </div>
            )}
          </Command>
        </PopoverContent>
      </Popover>

      {/* Sélection multiple : les encadreurs choisis apparaissent sous le champ */}
      {!isSingle && value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((e) => (
            <li
              key={e.id}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary py-1 pl-2 pr-1 text-xs text-secondary-foreground"
            >
              <span className="truncate">{formatEncadreur(e)}</span>
              <button
                type="button"
                aria-label={`Retirer ${formatEncadreur(e)}`}
                disabled={disabled}
                onClick={() => handleRemove(e.id)}
                className="rounded-sm p-0.5 opacity-60 hover:bg-foreground/10 hover:opacity-100 disabled:pointer-events-none"
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <div
          className="space-y-2 rounded-md border p-3"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
              e.preventDefault();
              handleCreate();
            }
          }}
        >
          <p className="text-xs font-medium">Nouvel encadreur</p>
          <div className="grid grid-cols-2 gap-2">
            <Input
              autoFocus
              placeholder="Nom *"
              value={draft.nom}
              onChange={(e) => setDraft((d) => ({ ...d, nom: e.target.value }))}
            />
            <Input
              placeholder="Prénom *"
              value={draft.prenom}
              onChange={(e) => setDraft((d) => ({ ...d, prenom: e.target.value }))}
            />
            <Input
              placeholder="Titre (Dr, Pr...)"
              value={draft.titre}
              onChange={(e) => setDraft((d) => ({ ...d, titre: e.target.value }))}
            />
            <Input
              type="email"
              placeholder="Email (optionnel)"
              aria-invalid={!emailOk}
              value={draft.email}
              onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isCreating}
              onClick={() => {
                setCreating(false);
                setDraft(EMPTY_DRAFT);
              }}
            >
              Annuler
            </Button>
            <Button type="button" disabled={!canCreate || isCreating} onClick={handleCreate}>
              {isCreating && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Créer et sélectionner
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}