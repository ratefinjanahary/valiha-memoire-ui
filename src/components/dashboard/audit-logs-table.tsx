"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { isAxiosError } from "axios";
import {
  ChevronLeft,
  ChevronRight,
  ScrollText,
  Search,
  SearchX,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  analyticsService,
  type AuditLog,
  type AuditMeta,
} from "@/services/analytics.service";
import {
  ACTION_OPTIONS,
  PERIOD_LABELS,
  actionLabel,
  actionVariant,
  describeDetails,
  formatAbsolute,
  formatWhen,
  periodStart,
  type AuditPeriod,
} from "@/lib/audit-format";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/* Réglages */

const ALL = "all";
const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const MIN_SPINNER_MS = 500;

// Hauteur de la carte = écran moins (header ~5rem + marges de la page).
// Ajuste le 9rem si ton layout change : c'est ce qui évite le scrollbar du navigateur.
const CARD_HEIGHT = "h-[calc(100dvh-9rem)] min-h-[30rem]";

interface Query {
  page: number;
  q: string;
  action: string;
  period: AuditPeriod;
}

const INITIAL_QUERY: Query = { page: 1, q: "", action: ALL, period: "all" };

export function AuditLogsTable() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [meta, setMeta] = useState<AuditMeta | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Filtres : `searchInput` suit la frappe, `query.q` n'est mis à jour qu'après le debounce
  const [query, setQuery] = useState<Query>(INITIAL_QUERY);
  const [searchInput, setSearchInput] = useState("");

  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [spinnerElapsed, setSpinnerElapsed] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // « Maintenant » pour les dates relatives (rafraîchi à chaque chargement et chaque minute)
  const [now, setNow] = useState(() => Date.now());

  // ids en attente de confirmation de suppression
  const [pending, setPending] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Ignore les réponses périmées quand l'utilisateur enchaîne les filtres
  const requestId = useRef(0);

  const load = useCallback(
    async (q: Query) => {
      const id = ++requestId.current;
      let chained = false;
      setIsFetching(true);
      try {
        const res = await analyticsService.getAuditLogs({
          page: q.page,
          limit: PAGE_SIZE,
          q: q.q || undefined,
          action: q.action === ALL ? undefined : q.action,
          from: periodStart(q.period),
        });
        if (id !== requestId.current) return;

        // Page courante vide (après suppression) : on recule, le rechargement suit
        if (res.data.length === 0 && q.page > 1) {
          chained = true;
          const lastPage = Math.max(1, res.meta.totalPages);
          setQuery((cur) => ({ ...cur, page: Math.min(q.page - 1, lastPage) }));
          return;
        }

        setLogs(res.data);
        setMeta(res.meta);
        setSelected(new Set());
        setError(null);
        setNow(Date.now());
      } catch (err) {
        if (id !== requestId.current) return;
        if (isAxiosError(err) && err.response?.status === 403) {
          setForbidden(true); // plus ADMIN côté serveur : retour au dashboard
          router.replace("/dashboard");
        } else {
          console.error("Erreur chargement audit logs", err);
          setError("Impossible de charger le journal d’audit.");
        }
      } finally {
        if (id === requestId.current && !chained) {
          setIsFetching(false);
          setIsInitialLoad(false);
        }
      }
    },
    [router],
  );

  useEffect(() => {
    void load(query);
  }, [query, load]);

  // Le Spinner reste affiché MIN_SPINNER_MS, même si l'API répond plus vite
  useEffect(() => {
    const timer = setTimeout(() => setSpinnerElapsed(true), MIN_SPINNER_MS);
    return () => clearTimeout(timer);
  }, []);

  // Dates relatives à jour
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // Debounce de la recherche : met à jour q et revient en page 1 en une seule fois
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      setQuery((cur) => (cur.q === next ? cur : { ...cur, q: next, page: 1 }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  /* Filtres */

  const filtersApplied =
    query.q !== "" || query.action !== ALL || query.period !== "all";
  const hasFilters = filtersApplied || searchInput !== "";

  function resetFilters() {
    setSearchInput("");
    setQuery(INITIAL_QUERY);
  }

  /* Sélection */

  const allSelected = logs.length > 0 && logs.every((l) => selected.has(l.id));
  const someSelected = selected.size > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelected(checked ? new Set(logs.map((l) => l.id)) : new Set());
  }

  function toggleOne(id: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /* Suppression */

  const confirmDelete = async () => {
    if (!pending) return;
    const ids = pending;
    const count = ids.length;

    setIsDeleting(true);
    try {
      if (count === 1) await analyticsService.deleteAuditLog(ids[0]);
      else await analyticsService.deleteAuditLogs(ids);

      // Retrait local immédiat : déclenche l'animation de sortie des lignes
      setLogs((prev) => prev.filter((l) => !ids.includes(l.id)));
      setSelected(new Set());
      setPending(null);

      toast.success(
        count === 1 ? "Entrée supprimée" : `${count} entrées supprimées`,
        {
          description:
            count === 1
              ? "Action retirée du journal d’audit."
              : "Actions retirées du journal d’audit.",
        },
      );

      // Resynchronisation (totaux, ligne qui remonte depuis la page suivante)
      await load(query);
    } catch (err) {
      console.error("Erreur suppression audit logs", err);
      setPending(null);

      toast.error(
        count === 1
          ? "Échec de la suppression"
          : `Échec de la suppression de ${count} entrées`,
        {
          description: "Une erreur est survenue. Vous pouvez réessayer.",
          action: { label: "Réessayer", onClick: () => setPending(ids) },
        },
      );
    } finally {
      setIsDeleting(false);
    }
  };

  /* Rendu */

  if (forbidden) return null;

  // Spinner : au moins MIN_SPINNER_MS ; prolongé si l'API n'a pas répondu ou si on
  // attend un nouveau résultat alors que la liste est vide (évite un faux « Aucun résultat »)
  const showSpinner =
    isInitialLoad || !spinnerElapsed || (isFetching && logs.length === 0);

  const pendingCount = pending?.length ?? 0;
  const total = meta?.total ?? 0;
  const description = !meta
    ? "Historique des actions effectuées sur la plateforme."
    : filtersApplied
      ? `${total.toLocaleString("fr-FR")} résultat${total > 1 ? "s" : ""} pour ces filtres.`
      : `${total.toLocaleString("fr-FR")} actions enregistrées sur la plateforme.`;

  const rangeStart = meta ? (meta.page - 1) * meta.limit + 1 : 0;
  const rangeEnd = meta ? Math.min(meta.page * meta.limit, meta.total) : 0;

  return (
    <Card className={`flex flex-col gap-4 overflow-hidden border-muted ${CARD_HEIGHT}`}>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Journal d&apos;audit</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>

        <AnimatePresence>
          {selected.size > 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
            >
              <Button
                variant="destructive"
                size="lg"
                onClick={() => setPending([...selected])}
              >
                <Trash2 className="h-4 w-4" />
                Supprimer ({selected.size})
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-4">
        {/* Filtres */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearchInput("");
              }}
              placeholder="Rechercher un utilisateur ou un détail"
              aria-label="Rechercher dans le journal d’audit"
              className="pl-8 pr-8"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <Select
            value={query.action}
            onValueChange={(v) =>
              setQuery((cur) => ({ ...cur, action: v ?? ALL, page: 1 }))
            }
          >
            <SelectTrigger className="w-full sm:w-52" aria-label="Filtrer par action">
              <SelectValue>
                {query.action === ALL ? "Toutes les actions" : actionLabel(query.action)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Toutes les actions</SelectItem>
              {ACTION_OPTIONS.map(({ group, items }) => (
                <SelectGroup key={group}>
                  <SelectLabel>{group}</SelectLabel>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={query.period}
            onValueChange={(v) =>
              setQuery((cur) => ({
                ...cur,
                period: (v ?? "all") as AuditPeriod,
                page: 1,
              }))
            }
          >
            <SelectTrigger className="w-full sm:w-48" aria-label="Filtrer par période">
              <SelectValue>{PERIOD_LABELS[query.period]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PERIOD_LABELS) as AuditPeriod[]).map((key) => (
                <SelectItem key={key} value={key}>
                  {PERIOD_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Réinitialiser
            </Button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void load(query)}>
              Réessayer
            </Button>
          </div>
        )}

        {showSpinner ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="h-5 w-5 text-primary" />
          </div>
        ) : logs.length === 0 ? (
          error ? null : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/20 px-4 text-center text-sm text-muted-foreground">
              {filtersApplied ? (
                <>
                  <SearchX className="h-6 w-6" />
                  <p>Aucune entrée ne correspond à ces filtres.</p>
                  <Button variant="outline" size="sm" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </Button>
                </>
              ) : (
                <>
                  <ScrollText className="h-6 w-6" />
                  <p>Aucune action enregistrée pour le moment.</p>
                </>
              )}
            </div>
          )
        ) : (
          <>
            {/* Le tableau défile dans la carte : plus de scrollbar du navigateur. */}
            <ScrollArea
              className={`min-h-0 flex-1 rounded-lg border transition-opacity ${
                isFetching ? "opacity-60" : "opacity-100"
              }`}
            >
              {/* <table> natif et non <Table> : le wrapper `overflow-x-auto` de <Table>
                  devient le conteneur de scroll et casse l'en-tête collant. */}
              <table
                aria-busy={isFetching}
                className="w-full table-fixed caption-bottom text-sm"
              >
                <TableHeader>
                  <TableRow className="border-b-0 hover:bg-transparent [&>th]:sticky [&>th]:top-0 [&>th]:z-10 [&>th]:bg-card [&>th]:shadow-[inset_0_-1px_0_0_var(--border)]">
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        indeterminate={someSelected}
                        onCheckedChange={(checked) => toggleAll(checked)}
                        aria-label="Tout sélectionner sur cette page"
                      />
                    </TableHead>
                    <TableHead className="w-44 sm:w-52">Action</TableHead>
                    <TableHead>Utilisateur</TableHead>
                    <TableHead className="hidden md:table-cell">Détails</TableHead>
                    <TableHead className="hidden w-44 md:table-cell">Date</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">Supprimer</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  <AnimatePresence initial={false}>
                    {logs.map((log) => {
                      const isSelected = selected.has(log.id);
                      const label = actionLabel(log.action);
                      const details = describeDetails(log.details);
                      const fullName = log.user
                        ? [log.user.prenom, log.user.nom].filter(Boolean).join(" ")
                        : "";

                      return (
                        // motion.tr : indépendant de la version de framer-motion.
                        // Seule la sortie (suppression) est animée.
                        <motion.tr
                          key={log.id}
                          exit={{
                            opacity: 0,
                            x: reduceMotion ? 0 : -24,
                            transition: { duration: 0.2 },
                          }}
                          data-state={isSelected ? "selected" : undefined}
                          className="border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted"
                        >
                          <TableCell>
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={(c) => toggleOne(log.id, c === true)}
                              aria-label={`Sélectionner l’entrée « ${label} »`}
                            />
                          </TableCell>

                          <TableCell>
                            <Badge
                              variant={actionVariant(log.action)}
                              title={log.action}
                              className="max-w-full"
                            >
                              <span className="min-w-0 truncate">{label}</span>
                            </Badge>
                            {/* Sur mobile, la colonne Date est masquée : on la remonte ici */}
                            <span className="mt-1 block truncate text-xs text-muted-foreground md:hidden">
                              {formatWhen(log.createdAt, now)}
                            </span>
                          </TableCell>

                          <TableCell>
                            {log.user ? (
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">
                                  {fullName || log.user.email}
                                </p>
                                {fullName && (
                                  <p
                                    className="truncate text-xs text-muted-foreground"
                                    title={log.user.email}
                                  >
                                    {log.user.email}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                Système ou compte supprimé
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="hidden md:table-cell">
                            {details ? (
                              <div
                                className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground"
                                title={log.details ?? undefined}
                              >
                                <span className="truncate">{details.text}</span>
                                {details.ref && (
                                  <span
                                    title={details.ref}
                                    className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground/80"
                                  >
                                    {details.ref.slice(0, 8)}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>

                          <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground md:table-cell">
                            <span title={formatAbsolute(log.createdAt)}>
                              {formatWhen(log.createdAt, now)}
                            </span>
                          </TableCell>

                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => setPending([log.id])}
                              aria-label={`Supprimer l’entrée « ${label} »`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </TableBody>
              </table>
            </ScrollArea>

            {/* Pied de tableau */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {selected.size > 0 ? (
                  <>
                    {selected.size} sélectionnée{selected.size > 1 ? "s" : ""} sur cette
                    page.{" "}
                    <Button
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      onClick={() => setSelected(new Set())}
                    >
                      Tout désélectionner
                    </Button>
                  </>
                ) : meta ? (
                  `${rangeStart.toLocaleString("fr-FR")}–${rangeEnd.toLocaleString("fr-FR")} sur ${meta.total.toLocaleString("fr-FR")}`
                ) : null}
              </p>

              {meta && meta.totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <span className="hidden px-1 text-sm tabular-nums text-muted-foreground sm:inline">
                    Page {meta.page} sur {meta.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={query.page <= 1 || isFetching}
                    onClick={() => setQuery((cur) => ({ ...cur, page: cur.page - 1 }))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Précédent
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={query.page >= meta.totalPages || isFetching}
                    onClick={() => setQuery((cur) => ({ ...cur, page: cur.page + 1 }))}
                  >
                    Suivant
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>

      {/* Confirmation (suppression unitaire ou groupée) */}
      <Dialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setPending(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingCount > 1
                ? `Supprimer ${pendingCount} entrées du journal ?`
                : "Supprimer cette entrée du journal ?"}
            </DialogTitle>
            <DialogDescription>
              Cette action est définitive. Seule la suppression elle-même sera
              conservée dans le journal.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isDeleting}
              onClick={() => setPending(null)}
            >
              Annuler
            </Button>
            <Button
              className={buttonVariants({ variant: "destructive" })}
              disabled={isDeleting}
              onClick={() => {
                void confirmDelete();
              }}
            >
              {isDeleting && <Spinner className="h-4 w-4" />}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}