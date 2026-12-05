"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { motion } from "motion/react";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  forgotPasswordSchema,
  verifyOtpSchema,
  type ForgotPasswordFormData,
  type VerifyOtpFormData,
} from "@/lib/validators/password-reset";
import { CircleCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";

type Step = "request" | "verify";
const RESEND_DELAY_S = 60; // aligné sur le cooldown backend
const SUCCESS_DISPLAY_MS = 3000; // durée d'affichage de l'état « code vérifié »

// Défini hors du composant : sinon il serait recréé à chaque rendu et démonterait les formulaires
function Shell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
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
            <CardDescription className="mx-auto max-w-sm text-balance wrap-break-word">
              {description}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="sm:px-10">{children}</CardContent>
      </Card>
    </motion.div>
  );
}

export default function ResetPasswordOtpPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // Reste à true entre la vérification réussie et la fin de la navigation :
  // évite un double clic qui rejouerait un code déjà consommé.
  const [redirecting, setRedirecting] = useState(false);

  const emailForm = useForm<ForgotPasswordFormData>({ resolver: zodResolver(forgotPasswordSchema) });
  const otpForm = useForm<VerifyOtpFormData>({ resolver: zodResolver(verifyOtpSchema) });

  // Compte à rebours avant de pouvoir redemander un code
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Demande (ou re-demande) de code. Le message est générique côté API (anti-énumération) :
  // on passe donc à l'étape suivante dans tous les cas, sans jamais laisser deviner si le compte existe.
  const requestCode = async (target: string): Promise<boolean> => {
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await authService.forgotPasswordOtp(target);
      setInfoMsg(res.message);
      setCooldown(RESEND_DELAY_S);
      return true;
    } catch (error) {
      setErrorMsg(getApiErrorMessage(error));
      return false;
    }
  };

  const onRequest = async ({ email: value }: ForgotPasswordFormData) => {
    if (await requestCode(value)) {
      setEmail(value);
      otpForm.reset({ code: "" });
      setStep("verify");
    }
  };

  // Le serveur ne change PAS le mot de passe ici : il vérifie le code, le consomme, et renvoie
  // un jeton à usage unique que la page /reset-password échange contre le nouveau mot de passe.
  const onVerify = async ({ code }: VerifyOtpFormData) => {
    setErrorMsg(null);
    try {
      const { resetToken } = await authService.verifyOtp({ email, code });
      const target = `/reset-password?token=${encodeURIComponent(resetToken)}`;
      setRedirecting(true); // → input vert + bouton verrouillé
      router.prefetch(target); // la page suivante se charge pendant l'affichage du succès
      await new Promise((r) => setTimeout(r, SUCCESS_DISPLAY_MS));
      router.replace(target);
    } catch (error) {
      setErrorMsg(getApiErrorMessage(error, "Code invalide ou expiré"));
      otpForm.resetField("code");
      otpForm.setFocus("code");
    }
  };

  // ─── Étape 1 : saisie de l'e-mail ───
  if (step === "request") {
    const { register, handleSubmit, formState } = emailForm;
    return (
      <Shell title="Réinitialisation par code" description="Nous vous enverrons un code à 6 chiffres par e-mail.">
        {errorMsg && (
          <Alert variant="destructive" className="mb-5 border-none bg-destructive/10">
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit(onRequest)} className="space-y-6" noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="email@example.com"
              aria-invalid={!!formState.errors.email}
              aria-describedby={formState.errors.email ? "email-error" : undefined}
              {...register("email")}
            />
            {formState.errors.email && (
              <p id="email-error" className="text-xs font-medium text-destructive">
                {formState.errors.email.message}
              </p>
            )}
          </div>

          <div className="flex justify-center">
            <Button
              size="lg"
              type="submit"
              disabled={formState.isSubmitting}
              className="w-full min-w-48 sm:w-auto"
            >
              {formState.isSubmitting ? (
                <>
                  <Spinner className="mr-2 h-4 w-4" />
                  Envoi...
                </>
              ) : (
                "Envoyer le code"
              )}
            </Button>
          </div>
        </form>

        <div className="mt-6 flex flex-col items-center gap-2 border-t pt-6 text-sm sm:flex-row sm:justify-between">
          <Link href="/forgot-password" className="text-primary hover:underline">
            Recevoir un lien à la place
          </Link>
          <Link href="/login" className="text-muted-foreground hover:underline">
            Retour à la connexion
          </Link>
        </div>
      </Shell>
    );
  }

  // ─── Étape 2 : saisie du code uniquement (le nouveau mot de passe se saisit sur /reset-password) ───
  const { register, handleSubmit, formState } = otpForm;
  const { errors, isSubmitting } = formState;
  const busy = isSubmitting || redirecting;

  return (
    <Shell title="Saisissez le code" description={`Code envoyé à ${email} (valable 10 minutes).`}>
      {infoMsg && !errorMsg && (
        <Alert className="mb-5">
          <AlertDescription>{infoMsg}</AlertDescription>
        </Alert>
      )}
      {errorMsg && (
        <Alert variant="destructive" className="mb-5 border-none bg-destructive/10">
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit(onVerify)} className="space-y-6" noValidate>
        {/* Largeur limitée : un champ de 6 chiffres étiré sur toute la carte serait disproportionné */}
        <div className="mx-auto w-full max-w-xs space-y-2">
          <Label htmlFor="code" className="justify-center">
            Code à 6 chiffres
          </Label>
          <div className="relative">
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              placeholder="123456"
              readOnly={busy}
              aria-invalid={!!errors.code}
              aria-describedby={errors.code ? "code-error" : undefined}
              {...register("code", {
                onChange: (e) => {
                  if (!busy && /^\d{6}$/.test(e.target.value)) {
                    void otpForm.handleSubmit(onVerify)();
                  }
                },
              })}
              className={`text-center text-lg font-semibold tracking-[0.4em] transition-colors ${
                redirecting ? "text-green-600 focus-visible:border-green-500 focus-visible:ring-green-200" : ""
              }`}
            />
            {redirecting && (
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500"
                aria-hidden
              >
                <CircleCheck className="h-5 w-5" />
              </motion.span>
            )}
          </div>
          {errors.code && (
            <p id="code-error" className="text-center text-xs font-medium text-destructive">
              {errors.code.message}
            </p>
          )}
        </div>

        <div className="flex justify-center">
          <Button size="lg" type="submit" disabled={busy} className="w-full min-w-48 sm:w-auto">
            {redirecting ? (
              <>
                <CircleCheck className="mr-2 h-4 w-4" />
                Code vérifié
              </>
            ) : isSubmitting ? (
              <>
                <Spinner className="mr-2 h-4 w-4" />
                Vérification...
              </>
            ) : (
              "Vérifier le code"
            )}
          </Button>
        </div>
      </form>

      <div className="mt-6 flex flex-col items-center gap-2 border-t pt-6 text-sm sm:flex-row sm:justify-between">
        <button
          type="button"
          disabled={cooldown > 0 || busy}
          onClick={() => requestCode(email)}
          className="text-primary hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
        >
          {cooldown > 0 ? `Renvoyer le code (${cooldown}s)` : "Renvoyer le code"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setErrorMsg(null);
            setInfoMsg(null);
            setStep("request");
          }}
          className="text-muted-foreground hover:underline disabled:cursor-not-allowed disabled:opacity-60"
        >
          Changer d&apos;e-mail
        </button>
      </div>
    </Shell>
  );
}