"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUp, Bot, Sparkles, Square, SquareArrowUpRight, SquarePen, TrendingUp } from "lucide-react";
import { searchService, AskStreamError, type AskSource, type TrendingKeyword } from "@/services/search.service";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, MotionConfig, type Variants } from "motion/react";
import { MemoireDetailModal } from "@/components/memoires/memoire-detail-modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

const MAX_LENGTH = 500;
const MAX_TRENDING_KEYWORDS = 4;
const MAX_PILL_BADGES = 3;

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string | null;
  sources: AskSource[];
  // loading : requête envoyée, rien reçu — streaming : sources et/ou texte en cours d'arrivée
  status: "done" | "loading" | "streaming" | "error";
};

/* ---------- Variants d'animation ---------- */

const stagger = (staggerChildren = 0.08, delayChildren = 0.1): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren, delayChildren } },
});

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
};

const popIn: Variants = {
  hidden: { opacity: 0, scale: 0.8 },
  show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300, damping: 20 } },
};

const sparklesIn: Variants = {
  hidden: { opacity: 0, scale: 0, rotate: -90 },
  show: { opacity: 1, scale: 1, rotate: 0, transition: { type: "spring", stiffness: 200, damping: 14 } },
};

/* ---------- Rendu de la réponse : puces, **gras** et citations [n] cliquables ---------- */

function renderInline(text: string, onCite: (n: number) => void): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const cite = part.match(/^\[(\d+)\]$/);
    if (cite) {
      const n = Number(cite[1]);
      return (
        <button
          key={i}
          type="button"
          onClick={() => onCite(n)}
          className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-primary/10 px-1 align-text-top text-xs font-medium text-primary hover:bg-primary/20"
          aria-label={`Ouvrir la source ${n}`}
        >
          {n}
        </button>
      );
    }
    return part;
  });
}

function AnswerText({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];

  const flush = () => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="list-disc space-y-1 pl-5">
        {bullets.map((b, i) => (
          <li key={i}>{renderInline(b, onCite)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const line of text.split("\n")) {
    const bullet = line.match(/^\s*[*-]\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1]);
    } else {
      flush();
      if (line.trim()) blocks.push(<p key={`p-${blocks.length}`}>{renderInline(line, onCite)}</p>);
    }
  }
  flush();

  return <div className="space-y-2 leading-relaxed">{blocks}</div>;
}

/** Pendant le flux, masque un « ** » ou un « [1 » encore incomplet pour ne pas afficher de symboles bruts. */
function hideUnfinishedMarkup(text: string) {
  return text.replace(/(\*\*[^*]*|\*|\[\d*)$/, "");
}

/* ---------- Sources : pilule sous la réponse + volet latéral ---------- */

/** Pilule affichée à la fin de la réponse : pastilles numérotées + « N sources ». */
function SourcesPill({ count, onClick }: { count: number; onClick: () => void }) {
  const shown = Math.min(count, MAX_PILL_BADGES);
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      aria-label={`Voir les ${count} sources`}
      className="inline-flex items-center gap-2 rounded-full border bg-card py-1 pl-1.5 pr-3 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-primary/5"
    >
      <span className="flex -space-x-1.5" aria-hidden>
        {Array.from({ length: shown }, (_, i) => (
          <span
            key={i}
            className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary/10 text-[10px] font-semibold text-primary"
          >
            {i + 1}
          </span>
        ))}
      </span>
      {count} {count > 1 ? "sources" : "source"}
    </motion.button>
  );
}

/** Une source dans le volet : numéro, titre, extrait et pertinence. Le détail complet est dans MemoireDetailModal. */
function SourceItem({ source, index, onOpen }: { source: AskSource; index: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-full rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-sm font-medium">
          <span className="mr-1.5 text-primary">[{index + 1}]</span>
          {source.titre}
        </span>
        <SquareArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
      </div>
      <p className="mt-1.5 line-clamp-4 text-xs text-muted-foreground">{source.extrait}…</p>
      <Badge variant="outline" className="mt-2 text-[11px]">
        pertinence {source.pertinence} %
      </Badge>
    </button>
  );
}

function SourcesSheet({
  open,
  onOpenChange,
  sources,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sources: AskSource[];
  onSelect: (id: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4 text-left">
          <SheetTitle>Sources</SheetTitle>
          <SheetDescription>
            {sources.length} {sources.length > 1 ? "mémoires utilisés" : "mémoire utilisé"} pour cette réponse
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-2 p-4">
            {sources.map((s, i) => (
              <SourceItem key={s.id} source={s} index={i} onOpen={() => onSelect(s.id)} />
            ))}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

/* ---------- Page ---------- */

function Chat() {
  const params = useSearchParams();
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // Volet des sources : on garde l'id du message même à la fermeture, pour que le contenu ne disparaisse pas pendant l'animation
  const [sourcesFor, setSourcesFor] = useState<string | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [trending, setTrending] = useState<TrendingKeyword[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const autoStarted = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const sheetSources = messages.find((m) => m.id === sourcesFor)?.sources ?? [];

  useEffect(() => {
    // « auto » pendant le flux : un défilement animé à chaque morceau de texte tremble
    bottomRef.current?.scrollIntoView({ behavior: busy ? "auto" : "smooth", block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    searchService
      .getTrendingKeywords(MAX_TRENDING_KEYWORDS)
      .then((data) => setTrending(data.slice(0, MAX_TRENDING_KEYWORDS)))
      .catch((error) => console.error("Erreur lors du chargement des tendances", error));
  }, []);

  const newConversation = () => {
    // Coupe un éventuel flux en cours
    abortRef.current?.abort();
    setMessages([]);
    setInput("");
    setOpenId(null);
    setSourcesOpen(false);
    setSourcesFor(null);
    router.replace("/assistant");
  };

  const openSources = (messageId: string) => {
    setSourcesFor(messageId);
    setSourcesOpen(true);
  };

  // Un clic sur une source ferme le volet puis ouvre la fiche du mémoire (évite deux couches modales superposées)
  const openSourceDetail = (id: string) => {
    setSourcesOpen(false);
    setOpenId(id);
  };

  const send = async (raw: string) => {
    const question = raw.trim().slice(0, MAX_LENGTH);
    if (question.length < 3 || busy) return;

    const assistantId = crypto.randomUUID();
    const controller = new AbortController();
    abortRef.current = controller;

    const patch = (fn: (m: Message) => Message) =>
      setMessages((ms) => ms.map((x) => (x.id === assistantId ? fn(x) : x)));

    setMessages((m) => [
      ...m,
      { id: crypto.randomUUID(), role: "user", text: question, sources: [], status: "done" },
      { id: assistantId, role: "assistant", text: null, sources: [], status: "loading" },
    ]);
    setInput("");
    setBusy(true);

    try {
      await searchService.askStream(question, {
        signal: controller.signal,
        onSources: (sources) => patch((x) => ({ ...x, sources, status: "streaming" })),
        onToken: (t) => patch((x) => ({ ...x, status: "streaming", text: (x.text ?? "") + t })),
      });
      patch((x) => ({ ...x, status: "done" }));
    } catch (error: unknown) {
      if (controller.signal.aborted) {
        // Arrêt demandé par l'utilisateur : on garde ce qui est déjà affiché
        patch((x) => ({ ...x, status: "done", text: x.text || "Génération interrompue." }));
      } else {
        const text =
          error instanceof AskStreamError
            ? error.status === 429
              ? "Trop de questions d'affilée. Patientez une minute avant de réessayer."
              : error.message
            : "L'assistant est indisponible pour le moment. Réessayez dans un instant.";
        patch((x) => ({ ...x, status: "error", text }));
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  // Question préremplie depuis la page de recherche : /assistant?q=...
  useEffect(() => {
    const q = params.get("q");
    if (q && !autoStarted.current) {
      autoStarted.current = true;
      void send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void send(input);
  };

  const actionButtonClass = "absolute right-1.5 top-1/2 h-8 w-8 -translate-y-1/2";

  return (
    // reducedMotion="user" : respecte la préférence « réduire les animations » du système
    <MotionConfig reducedMotion="user">
      <div className="mx-auto flex h-[calc(100dvh-8rem)] max-w-3xl flex-col">
        {messages.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex justify-end pb-2"
          >
            <Button type="button" variant="ghost" size="sm" onClick={newConversation}>
              <SquarePen className="mr-1.5 h-4 w-4" />
              Nouvelle conversation
            </Button>
          </motion.div>
        )}
        {/* Fil de conversation */}
        {messages.length === 0 ? (
          <motion.div
            variants={stagger(0.12, 0.05)}
            initial="hidden"
            animate="show"
            className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 text-center"
          >
            <div className="flex flex-col items-center">
              {/* Icône Sparkles : entrée en spring, puis pulsation douce en boucle */}
              <motion.div
                variants={sparklesIn}
                className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-primary/10 text-primary"
              >
                <motion.div
                  animate={{ scale: [1, 1.18, 1], rotate: [0, 12, -8, 0] }}
                  transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
                >
                  <Sparkles className="h-7 w-7" />
                </motion.div>
              </motion.div>

              <motion.h1 variants={fadeUp} className="text-3xl font-semibold text-primary">
                Assistant Valiha
              </motion.h1>
              <motion.p variants={fadeUp} className="mx-auto mt-2 max-w-xl text-md text-muted-foreground">
                Posez une question sur les mémoires du catalogue. Les réponses s&apos;appuient uniquement sur les
                résumés des mémoires, avec leurs sources.
              </motion.p>
            </div>
          </motion.div>
        ) : (
          <ScrollArea className="min-h-0 flex-1 -mr-4">
            <div className="space-y-6 py-4 pl-1 pr-8">
              {messages.map((m) =>
                m.role === "user" ? (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, x: 24, scale: 0.97 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                      {m.text}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, ease: "easeOut", delay: 0.1 }}
                    className="flex gap-3"
                  >
                    <motion.div
                      initial={{ scale: 0, rotate: -45 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.15 }}
                      className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                    >
                      <Bot className="h-4 w-4" />
                    </motion.div>
                    <div className="min-w-0 flex-1 space-y-3">
                      {/* Attente : rien reçu, ou sources reçues mais pas encore de texte */}
                      {(m.status === "loading" || (m.status === "streaming" && !m.text)) && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground"
                        >
                          <Spinner className="h-4 w-4" />
                          {m.status === "loading" ? "Recherche dans le catalogue…" : "Rédaction de la réponse…"}
                        </motion.div>
                      )}

                      {/* Texte, en cours d'écriture ou terminé */}
                      {m.text && m.status !== "error" && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.25 }}
                          className="rounded-lg bg-muted px-4 py-3 text-sm"
                        >
                          <AnswerText
                            text={m.status === "streaming" ? hideUnfinishedMarkup(m.text) : m.text}
                            onCite={(n) => m.sources[n - 1] && setOpenId(m.sources[n - 1].id)}
                          />
                        </motion.div>
                      )}

                      {m.status === "done" && !m.text && (
                        <div className="rounded-lg bg-muted px-4 py-3 text-sm">
                          La rédaction de la réponse a échoué. Voici les mémoires les plus proches de votre question.
                        </div>
                      )}

                      {m.status === "error" && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive"
                        >
                          {m.text}
                        </motion.div>
                      )}

                      {/* Les sources arrivent avant le texte : la pilule apparaît dès qu'on les a, sous la réponse */}
                      {m.sources.length > 0 && (
                        <div>
                          <SourcesPill count={m.sources.length} onClick={() => openSources(m.id)} />
                        </div>
                      )}
                    </div>
                  </motion.div>
                ),
              )}
              <div ref={bottomRef} />
            </div>
          </ScrollArea>
        )}

        {/* Mots-clés populaires : en haut à gauche, juste sous la bordure */}
        {messages.length === 0 && trending.length > 0 && (
          <motion.div
            variants={stagger(0.07, 0.5)}
            initial="hidden"
            animate="show"
            className="mb-2.5 flex flex-wrap items-center justify-start gap-2"
          >
            <motion.span variants={popIn} className="text-muted-foreground" aria-hidden>
              <TrendingUp className="h-3.5 w-3.5" />
            </motion.span>
            {trending.map((t) => (
              <motion.div key={t.motCleId} variants={popIn} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                <Badge
                  variant="outline"
                  onClick={() => void send(`Quels mémoires portent sur « ${t.libelle} » ?`)}
                  className="cursor-pointer py-1.5 transition-colors hover:bg-primary/10"
                >
                  {t.libelle}
                  <span className="ml-1 text-[10px] opacity-50">({t.count})</span>
                </Badge>
              </motion.div>
            ))}
          </motion.div>
        )}
        {/* Saisie */}
        <motion.form
          onSubmit={onSubmit}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut", delay: 0.25 }}
          className="border-t pt-3"
        >

          <div className="relative">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={MAX_LENGTH}
              placeholder="Écrivez votre question…"
              enterKeyHint="send"
              disabled={busy}
              className="h-11 rounded-lg bg-card pr-14"
            />
            {busy ? (
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={() => abortRef.current?.abort()}
                aria-label="Arrêter la génération"
                className={actionButtonClass}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={input.trim().length < 3}
                aria-label="Envoyer la question"
                className={actionButtonClass}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
            )}
          </div>
        </motion.form>

        <SourcesSheet
          open={sourcesOpen}
          onOpenChange={setSourcesOpen}
          sources={sheetSources}
          onSelect={openSourceDetail}
        />
        <MemoireDetailModal memoireId={openId} isOpen={openId !== null} onClose={() => setOpenId(null)} />
      </div>
    </MotionConfig>
  );
}

export default function AssistantPage() {
  // useSearchParams impose un Suspense dans l'App Router de Next
  return (
    <Suspense fallback={null}>
      <Chat />
    </Suspense>
  );
}