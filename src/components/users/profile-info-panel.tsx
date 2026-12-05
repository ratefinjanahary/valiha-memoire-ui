"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore, type UserRole } from "@/stores/authStore";

const ROLE_LABELS: Record<UserRole, string> = {
  PUBLIC: "Public",
  ETUDIANT: "Étudiant",
  DOCUMENTALISTE: "Documentaliste",
  ADMIN: "Administrateur",
};

const getInitials = (prenom?: string, nom?: string) =>
  ((prenom?.charAt(0) ?? "") + (nom?.charAt(0) ?? "")).toUpperCase() || "U";

interface ProfileInfoPanelProps {
  onEdit: () => void;
}

export function ProfileInfoPanel({ onEdit }: ProfileInfoPanelProps) {
  const user = useAuthStore((s) => s.user);
  if (!user) return null;

  const rows: { label: string; value: string }[] = [
    { label: "Prénom", value: user.prenom },
    { label: "Nom", value: user.nom },
    { label: "Email", value: user.email },
    { label: "Rôle", value: ROLE_LABELS[user.role] ?? user.role },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground">
          {getInitials(user.prenom, user.nom)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-lg font-medium">
            {user.prenom} {user.nom}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <dl className="divide-y rounded-md border">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
          >
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0 truncate font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>

      <Button variant="outline" onClick={onEdit}>
        <Pencil className="h-4 w-4 mr-2" />
        Modifier mes informations
      </Button>
    </div>
  );
}