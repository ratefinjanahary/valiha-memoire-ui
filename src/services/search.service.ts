import { z } from 'zod';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Memoire } from '@/types/memoire';

export interface TrendingKeyword {
  motCleId: string;
  libelle: string;
  count: number;
}

const AskSourceSchema = z.object({
  id: z.string(),
  titre: z.string(),
  pertinence: z.number(), // similarité cosinus × 100
  extrait: z.string(),
});

// Forme renvoyée par POST /memoires/ask (version non streamée)
const AskResponseSchema = z.object({
  answer: z.string().nullable(),
  sources: z.array(AskSourceSchema),
});

// Événements SSE de POST /memoires/ask/stream
const SourcesEventSchema = z.array(AskSourceSchema);
const TokenEventSchema = z.object({ text: z.string() });
const ErrorEventSchema = z.object({ message: z.string() });

export type AskResponse = z.infer<typeof AskResponseSchema>;
export type AskSource = z.infer<typeof AskSourceSchema>;

export interface AskStreamHandlers {
  signal?: AbortSignal;
  onSources: (sources: AskSource[]) => void;
  onToken: (text: string) => void;
}

/** Erreur du flux : `status` est le code HTTP quand l'échec vient de la réponse initiale (400, 401, 429…). */
export class AskStreamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'AskStreamError';
  }
}

/** Décode un bloc SSE (« event: … / data: … ») et le transmet au bon gestionnaire. */
function dispatchEvent(raw: string, handlers: AskStreamHandlers) {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return;

  const data = JSON.parse(dataLines.join('\n'));
  switch (event) {
    case 'sources':
      handlers.onSources(SourcesEventSchema.parse(data));
      break;
    case 'token':
      handlers.onToken(TokenEventSchema.parse(data).text);
      break;
    case 'error':
      throw new AskStreamError(ErrorEventSchema.parse(data).message);
    // « done » : rien à faire, la fin du flux suffit
  }
}

export const searchService = {
  // Recherche Sémantique Vectorielle
  searchSemantic: async (query: string) => {
    const { data } = await api.post<Memoire[]>('/memoires/search-semantic', { query });
    // Si l'API renvoie { data: [...] }, on s'adapte, mais en général c'est directement un tableau
    return Array.isArray(data) ? data : (data as any).data || [];
  },

  // Question en langage naturel : réponse rédigée + mémoires sources (RAG), en un seul bloc
  askAssistant: async (question: string): Promise<AskResponse> => {
    const { data } = await api.post('/memoires/ask', { question });
    return AskResponseSchema.parse(data);
  },

  /**
   * Même chose en flux. axios ne sait pas lire un flux dans le navigateur : on utilise fetch,
   * en reproduisant ce que fait l'intercepteur de `api` (URL de base, cookies, jeton Bearer).
   */
  askStream: async (question: string, handlers: AskStreamHandlers): Promise<void> => {
    const token = useAuthStore.getState().token;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${api.defaults.baseURL}/memoires/ask/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ question }),
      credentials: 'include',
      signal: handlers.signal,
    });

    if (!res.ok || !res.body) {
      // Nest renvoie { message, statusCode } pour les erreurs HTTP
      const body = await res.json().catch(() => null);
      const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
      throw new AskStreamError(message || "L'assistant est indisponible pour le moment.", res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Un événement SSE se termine par une ligne vide
      let end: number;
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const raw = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        dispatchEvent(raw, handlers);
      }
    }
  },

  // Mots-clés tendances (cache 5 min côté backend)
  getTrendingKeywords: async (limit: number = 10) => {
    const { data } = await api.get<TrendingKeyword[]>('/mot-cles/trending', { params: { limit } });
    return data;
  },
};