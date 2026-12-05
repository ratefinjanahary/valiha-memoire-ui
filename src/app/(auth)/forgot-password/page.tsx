"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { motion } from "motion/react";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/lib/api-error";
import { forgotPasswordSchema, type ForgotPasswordFormData } from "@/lib/validators/password-reset";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";

export default function ForgotPasswordPage() {
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async ({ email }: ForgotPasswordFormData) => {
    setErrorMsg(null);
    try {
      const res = await authService.forgotPassword(email);
      // Message générique renvoyé par l'API (anti-énumération) : on l'affiche tel quel,
      // sans jamais laisser entendre que le compte existe ou non.
      setSuccessMsg(res.message);
    } catch (error) {
      setErrorMsg(getApiErrorMessage(error));
    }
  };

  return (
    <motion.div
      className="w-full"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Card className="w-full rounded-lg bg-background/10 py-10 backdrop-blur-sm">
        <CardHeader className="space-y-2 text-center sm:px-10">
          <CardTitle className="text-2xl font-bold text-primary">Mot de passe oublié</CardTitle>
          <CardDescription className="mx-auto max-w-sm text-balance">
            Entrez votre e-mail, nous vous enverrons un lien de réinitialisation.
          </CardDescription>
        </CardHeader>

        <CardContent className="sm:px-10">
          {successMsg ? (
            <div className="space-y-6">
              <Alert>
                <AlertDescription>{successMsg}</AlertDescription>
              </Alert>
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  size="lg"
                  render={<Link href="/login">Retour à la connexion</Link>}
                />
              </div>
            </div>
          ) : (
            <>
              {errorMsg && (
                <Alert variant="destructive" className="mb-5 border-none bg-destructive/10">
                  <AlertDescription>{errorMsg}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="email@example.com"
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    {...register("email")}
                  />
                  {errors.email && (
                    <p id="email-error" className="text-xs font-medium text-destructive">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="flex justify-center">
                  <Button
                    size="lg"
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full min-w-48 sm:w-auto"
                  >
                    {isSubmitting ? (
                      <>
                        <Spinner className="mr-2 h-4 w-4" />
                        Envoi...
                      </>
                    ) : (
                      "Envoyer le lien"
                    )}
                  </Button>
                </div>
              </form>

              <div className="mt-6 flex flex-col items-center gap-2 border-t pt-6 text-sm sm:flex-row sm:justify-between">
                <Link href="/reset-password-otp" className="text-primary hover:underline">
                  Recevoir un code à la place
                </Link>
                <Link href="/login" className="text-muted-foreground hover:underline">
                  Retour à la connexion
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}