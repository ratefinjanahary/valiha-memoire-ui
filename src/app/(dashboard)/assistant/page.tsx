"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUp, Bot, Square, SquareArrowUpRight } from "lucide-react";
import { motion } from "framer-motion";

import { searchService, AskStreamError, type AskSource } from "@/services/search.service";
import { MemoireDetailModal } from "@/components/memoires/memoire-detail-modal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { ScrollArea } from "@/components/ui/scroll-area";

const MAX_LENGTH = 500;

const SUGGESTIONS = [
  "Quels travaux portent sur l'Union européenne ?",
  "Comment les écrivains malgaches expriment-ils la nostalgie ?",
  "Les petits prêts aux paysans améliorent-ils leur situation financière ?",
  "Comment gérer les déchets en ville ?",
];

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string | null;
  sources: AskSource[];
  // loading : requête envoyée, rien reçu — streaming : sources et/ou texte en cours d'arrivée
  status: "done" | "loading" | "streaming" | "error";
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

/* ---------- Carte de source ---------- */

function SourceCard({ source, index, onOpen }: { source: AskSource; index: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-sm font-medium">
          <span className="mr-1.5 text-primary">[{index + 1}]</span>
          {source.titre}
        </span>
        <SquareArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
      </div>
      <p className="mt-1.5 line-clamp-3 text-xs text-muted-foreground">{source.extrait}…</p>
      <Badge variant="outline" className="mt-2 text-[11px]">
        pertinence {source.pertinence} %
      </Badge>
    </button>
  );
}

/* ---------- Page ---------- */

function Chat() {
  const params = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const autoStarted = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // « auto » pendant le flux : un défilement animé à chaque morceau de texte tremble
    bottomRef.current?.scrollIntoView({ behavior: busy ? "auto" : "smooth", block: "end" });
  }, [messages, busy]);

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

  const actionButtonClass = "absolute right-1.5 top-[calc(50%+6px)] h-8 w-8 -translate-y-1/2";

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-3xl flex-col">
      {/* Fil de conversation */}
      <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-3xl flex-col">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
            <div>
              <h1 className="text-2xl font-semibold text-primary">Assistant Valiha</h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Posez une question sur les mémoires du catalogue. Les réponses s&apos;appuient uniquement sur les
                résumés des mémoires, avec leurs sources.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <Badge
                  key={s}
                  variant="outline"
                  onClick={() => void send(s)}
                  className="cursor-pointer whitespace-normal py-2 text-left transition-colors hover:bg-primary/10"
                >
                  {s}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-6 px-1 py-4">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                    {m.text}
                  </div>
                </div>
              ) : (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex gap-3"
                >
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    {/* Attente : rien reçu, ou sources reçues mais pas encore de texte */}
                    {(m.status === "loading" || (m.status === "streaming" && !m.text)) && (
                      <div className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
                        <Spinner className="h-4 w-4" />
                        {m.status === "loading" ? "Recherche dans le catalogue…" : "Rédaction de la réponse…"}
                      </div>
                    )}

                    {/* Texte, en cours d'écriture ou terminé */}
                    {m.text && m.status !== "error" && (
                      <div className="rounded-lg bg-muted px-4 py-3 text-sm">
                        <AnswerText
                          text={m.status === "streaming" ? hideUnfinishedMarkup(m.text) : m.text}
                          onCite={(n) => m.sources[n - 1] && setOpenId(m.sources[n - 1].id)}
                        />
                      </div>
                    )}

                    {m.status === "done" && !m.text && (
                      <div className="rounded-lg bg-muted px-4 py-3 text-sm">
                        La rédaction de la réponse a échoué. Voici les mémoires les plus proches de votre question.
                      </div>
                    )}

                    {m.status === "error" && (
                      <div className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">{m.text}</div>
                    )}

                    {/* Les sources arrivent avant le texte : on les affiche dès qu'on les a */}
                    {m.sources.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-muted-foreground">Sources</p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {m.sources.map((s, i) => (
                            <SourceCard key={s.id} source={s} index={i} onOpen={() => setOpenId(s.id)} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              ),
            )},
            <div ref={bottomRef} />
          </div>
        </ScrollArea>
      </div>

      {/* Saisie */}
      <form onSubmit={onSubmit} className="relative border-t pt-3">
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
      </form>

      <MemoireDetailModal memoireId={openId} isOpen={openId !== null} onClose={() => setOpenId(null)} />
    </div>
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