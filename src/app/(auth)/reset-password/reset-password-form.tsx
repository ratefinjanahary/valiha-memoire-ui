"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { motion } from "motion/react";
import { Eye, EyeOff } from "lucide-react";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/lib/api-error";
import { resetPasswordSchema, type ResetPasswordFormData } from "@/lib/validators/password-reset";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";

// Défini hors du composant : sinon il serait recréé à chaque rendu et démonterait le formulaire
// (perte des valeurs saisies).
function Wrapper({ children, title, description }: { children: React.ReactNode; title: string; description?: string }) {
  return (
    <motion.div
      className="w-full"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Card className="w-full rounded-lg bg-background/10 py-10 backdrop-blur-sm">
        <CardHeader className="space-y-2 text-center sm:px-10">
          <CardTitle className="text-2xl font-bold text-primary">{title}</CardTitle>
          {description && (
            <CardDescription className="mx-auto max-w-sm text-balance">{description}</CardDescription>
          )}
        </CardHeader>
        <CardContent className="sm:px-10">{children}</CardContent>
      </Card>
    </motion.div>
  );
}

export function ResetPasswordForm({ token }: { token: string | null }) {
  const router = useRouter();
  const [done, setDone] = useState(false); // reste true jusqu'à la fin de la navigation
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({ resolver: zodResolver(resetPasswordSchema) });

  const busy = isSubmitting || done;

  const onSubmit = async ({ newPassword }: ResetPasswordFormData) => {
    if (!token || busy) return;
    setErrorMsg(null);
    try {
      await authService.resetPassword({ token, newPassword });
      setDone(true);
      toast.success("Mot de passe modifié");
      router.replace("/login");
    } catch (error) {
      setErrorMsg(getApiErrorMessage(error, "Lien invalide ou expiré"));
    }
  };

  // État : lien sans token
  if (!token) {
    return (
      <Wrapper title="Lien invalide">
        <Alert variant="destructive" className="mb-6 border-none bg-destructive/10">
          <AlertDescription>Ce lien est incomplet ou invalide.</AlertDescription>
        </Alert>
        <div className="flex justify-center">
          <Button
            size="lg"
            render={<Link href="/forgot-password">Demander un nouveau lien</Link>}
          />
        </div>
      </Wrapper>
    );
  }

  // État : formulaire (+ erreur éventuelle)
  return (
    <Wrapper title="Nouveau mot de passe" description="Choisissez un mot de passe d'au moins 8 caractères.">
      {errorMsg && (
        <Alert variant="destructive" className="mb-5 border-none bg-destructive/10">
          <AlertDescription>
            {errorMsg}{" "}
            <Link href="/forgot-password" className="font-semibold underline">
              Demander un nouveau lien
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <div className="space-y-2">
          <Label htmlFor="newPassword">Nouveau mot de passe</Label>
          <div className="relative">
            <Input
              id="newPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              aria-invalid={!!errors.newPassword}
              aria-describedby={errors.newPassword ? "newPassword-error" : undefined}
              {...register("newPassword")}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.newPassword && (
            <p id="newPassword-error" className="text-xs font-medium text-destructive">
              {errors.newPassword.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
          <Input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            aria-invalid={!!errors.confirmPassword}
            aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p id="confirmPassword-error" className="text-xs font-medium text-destructive">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button size="lg" type="submit" disabled={busy} className="w-full min-w-48 sm:w-auto">
            {busy ? (
              <>
                <Spinner className="mr-2 h-4 w-4" />
                {done ? "Redirection..." : "Enregistrement..."}
              </>
            ) : (
              "Réinitialiser le mot de passe"
            )}
          </Button>
        </div>
      </form>
    </Wrapper>
  );
}