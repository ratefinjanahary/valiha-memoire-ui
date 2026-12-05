"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/users/password-input";
import { useAuthStore } from "@/stores/authStore";
import { authService } from "@/services/auth.service";

interface DeleteAccountSectionProps {
  /** Permet à la modale parente de bloquer sa fermeture pendant l'envoi */
  onBusyChange?: (busy: boolean) => void;
  /** Appelé juste avant la déconnexion, pour fermer la modale parente */
  onDeleted?: () => void;
}

export function DeleteAccountSection({ onBusyChange, onDeleted }: DeleteAccountSectionProps) {
  const { user, logout } = useAuthStore();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleOpenChange = (next: boolean) => {
    if (isDeleting) return;
    setOpen(next);
    if (!next) {
      setPassword("");
      setError(null);
    }
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !password) return;

    setIsDeleting(true);
    onBusyChange?.(true);
    setError(null);
    try {
      await authService.deleteUser(user.id, password);
      toast.success("Votre compte a été supprimé avec succès.");
      setOpen(false);
      onDeleted?.();
      logout();
      router.push("/");
    } catch (err: any) {
      console.error("delete profile error:", err);
      setError(
        err?.response?.data?.message ??
          "Une erreur est survenue lors de la suppression de votre compte.",
      );
    } finally {
      setIsDeleting(false);
      onBusyChange?.(false);
    }
  };

  return (
    <>
      <section className="rounded-md border border-destructive/30 p-4">
        <h3 className="text-sm font-medium text-destructive">Zone de danger</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          La suppression de votre compte est définitive. Toutes vos données seront perdues.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-3 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setOpen(true)}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Supprimer mon compte
        </Button>
      </section>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent showCloseButton={false} className="max-w-sm">
          <form onSubmit={handleDelete} className="space-y-4">
            <DialogHeader>
              <div className="flex items-center gap-3 mb-1">
                <div className="flex items-center justify-center w-10 h-10 rounded-md bg-destructive/10 shrink-0">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                </div>
                <DialogTitle>Supprimer mon compte</DialogTitle>
              </div>
              <DialogDescription>
                Cette action est définitive et toutes vos données seront perdues. Saisissez votre
                mot de passe pour confirmer.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="delete-account-password">Mot de passe</Label>
              <PasswordInput
                id="delete-account-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                autoComplete="current-password"
                aria-invalid={!!error}
                disabled={isDeleting}
              />
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>

            <DialogFooter>
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isDeleting}
              >
                Annuler
              </Button>
              <Button type="submit" size="lg" variant="destructive" disabled={isDeleting || !password}>
                {isDeleting ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4 mr-2" />
                )}
                {isDeleting ? "Suppression..." : "Supprimer définitivement"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}