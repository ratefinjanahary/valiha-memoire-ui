/**
 * Libellés, couleurs et formatage du journal d’audit.
 * Les clés d’ACTION_META reprennent AuditAction (audit.actions.ts côté backend).
 * Une action inconnue (ajoutée plus tard côté backend) reste affichée grâce aux fallbacks.
 */

export type AuditBadgeVariant =
  | "violet-soft"
  | "violet-outline"
  | "secondary"
  | "destructive";

export const ACTION_GROUPS = [
  "Mémoires",
  "Compte et accès",
  "Consultation",
  "Administration",
] as const;

interface ActionMeta {
  label: string;
  variant: AuditBadgeVariant;
  group: (typeof ACTION_GROUPS)[number];
}

const ACTION_META: Record<string, ActionMeta> = {
  SUBMIT_MEMOIRE: { label: "Mémoire soumis", variant: "violet-soft", group: "Mémoires" },
  VALIDATE_MEMOIRE: { label: "Mémoire validé", variant: "violet-outline", group: "Mémoires" },
  REJECT_MEMOIRE: { label: "Mémoire rejeté", variant: "destructive", group: "Mémoires" },
  UPDATE_MEMOIRE: { label: "Mémoire modifié", variant: "secondary", group: "Mémoires" },
  DELETE_MEMOIRE: { label: "Mémoire supprimé", variant: "destructive", group: "Mémoires" },

  LOGIN: { label: "Connexion", variant: "violet-outline", group: "Compte et accès" },
  REGISTER: { label: "Inscription", variant: "violet-outline", group: "Compte et accès" },
  UPDATE_PROFILE: { label: "Profil modifié", variant: "secondary", group: "Compte et accès" },
  FORGOT_PASSWORD: { label: "Mot de passe oublié", variant: "secondary", group: "Compte et accès" },
  RESET_PASSWORD: { label: "Mot de passe réinitialisé", variant: "secondary", group: "Compte et accès" },

  SEARCH: { label: "Recherche", variant: "secondary", group: "Consultation" },
  EXPORT_BIBTEX: { label: "Export BibTeX", variant: "secondary", group: "Consultation" },

  UPDATE_ROLE: { label: "Rôle modifié", variant: "secondary", group: "Administration" },
  DELETE_USER: { label: "Utilisateur supprimé", variant: "destructive", group: "Administration" },
  AUDIT_LOG_DELETED: { label: "Journal purgé", variant: "destructive", group: "Administration" },
};

/** Options du filtre « Action », groupées par catégorie. */
export const ACTION_OPTIONS = ACTION_GROUPS.map((group) => ({
  group,
  items: Object.entries(ACTION_META)
    .filter(([, meta]) => meta.group === group)
    .map(([value, meta]) => ({ value, label: meta.label })),
}));

/* "SOME_ACTION" -> "Some action" */
function fallbackLabel(action: string) {
  const text = action.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function fallbackVariant(action: string): AuditBadgeVariant {
  const a = action.toUpperCase();
  if (/(DELETE|SUPPR|REJECT|REJET|FAIL|ECHEC|DENIED)/.test(a)) return "destructive";
  if (/(CREATE|VALID|APPROV|LOGIN|REGISTER)/.test(a)) return "violet-outline";
  if (/SUBMIT/.test(a)) return "violet-soft";
  return "secondary";
}

export function actionLabel(action: string) {
  return ACTION_META[action]?.label ?? fallbackLabel(action);
}

export function actionVariant(action: string): AuditBadgeVariant {
  return ACTION_META[action]?.variant ?? fallbackVariant(action);
}

/* Détails */

export interface DetailsView {
  /** Phrase lisible */
  text: string;
  /** Identifiant technique (affiché tronqué, complet au survol) */
  ref?: string;
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "administrateur",
  ETUDIANT: "étudiant",
};

const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

/**
 * Transforme les détails bruts écrits par le backend
 * (« memoireId:… », « role_updated_for:…_to:… », etc.) en texte lisible.
 * Le texte brut reste disponible au survol dans le tableau.
 */
export function describeDetails(details: string | null | undefined): DetailsView | null {
  if (!details) return null;

  const role = details.match(/^role_updated_for:(.+?)_to:(.+)$/);
  if (role) {
    const label = ROLE_LABELS[role[2]] ?? role[2].toLowerCase();
    return { text: `Rôle de ${role[1]} changé en ${label}` };
  }

  const memoire = details.match(/^memoireId:(.+)$/);
  if (memoire) return { text: "Mémoire", ref: memoire[1] };

  const email = details.match(/^email:(.+)$/);
  if (email) return { text: `Adresse e-mail ${email[1]}` };

  // « 1 entrée supprimée (uuid) »
  const withRef = details.match(new RegExp(`^(.*?)\\s*\\((${UUID})\\)$`));
  if (withRef) return { text: withRef[1], ref: withRef[2] };

  return { text: details };
}

/* Dates */

const absoluteFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
});
const relativeFormat = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });

/** « 3 déc. 2026, 15:52 » */
export function formatAbsolute(iso: string) {
  return absoluteFormat.format(new Date(iso));
}

/** Relatif pendant les premières 24 h (« il y a 12 minutes »), absolu ensuite. */
export function formatWhen(iso: string, now: number) {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return "à l’instant";
  if (abs < 3600) return relativeFormat.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return relativeFormat.format(Math.round(seconds / 3600), "hour");
  return formatAbsolute(iso);
}

/* Période */

export type AuditPeriod = "all" | "today" | "7d" | "30d";

export const PERIOD_LABELS: Record<AuditPeriod, string> = {
  all: "Toute la période",
  today: "Aujourd’hui",
  "7d": "7 derniers jours",
  "30d": "30 derniers jours",
};

/** Début de période (ISO, fuseau local de l’utilisateur), calculé au moment de la requête. */
export function periodStart(period: AuditPeriod): string | undefined {
  if (period === "all") return undefined;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (period === "7d") start.setDate(start.getDate() - 6);
  if (period === "30d") start.setDate(start.getDate() - 29);
  return start.toISOString();
}