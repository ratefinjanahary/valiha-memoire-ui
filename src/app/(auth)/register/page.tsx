"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Loader2,
  GraduationCap,
  Eye,
  EyeOff,
  ArrowLeft,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  type Variants,
} from "motion/react";

import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/authStore";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldLabel,
  FieldError,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";

const formSchema = z.object({
  nom: z.string().min(2, "Nom trop court"),
  prenom: z.string().min(2, "Prénom trop court"),
  email: z.string().email("Email invalide"),
  password: z.string().min(6, "Le mot de passe doit faire au moins 6 caractères"),
  role: z.enum(["PUBLIC", "ETUDIANT", "DOCUMENTALISTE", "ADMIN"]),
});

type FormValues = z.infer<typeof formSchema>;

const TOTAL_STEPS = 2;
const STEP_ONE_FIELDS: (keyof FormValues)[] = ["nom", "prenom"];
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]; // easeOutExpo

const STEP_COPY = {
  1: {
    title: "Créer un compte",
    description: "Rejoignez Valiha pour consulter les mémoires",
  },
  2: {
    title: "Vos identifiants",
    description: "Dernière étape avant de rejoindre Valiha",
  },
} as const;

/** Entrée de la carte : une seule fois, au chargement de la page. */
const cardVariants: Variants = {
  hidden: { opacity: 0, y: 40, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, ease: EASE },
  },
};

/**
 * Panneau d'une étape : il s'efface en glissant dans le sens de la navigation
 * (avant = vers la gauche, retour = vers la droite) et orchestre le stagger
 * de ses champs.
 */
const panelVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.2, delayChildren: 0.1, staggerChildren: 0.07 },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -24,
    transition: { duration: 0.18, ease: "easeIn" },
  }),
};

/** Champs : arrivent depuis le côté d'où l'on vient (direction = 1 → depuis la droite). */
const itemVariants: Variants = {
  hidden: (direction: number) => ({ opacity: 0, x: direction * 24 }),
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.35, ease: EASE },
  },
};

export default function RegisterPage() {
  const router = useRouter();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      nom: "",
      prenom: "",
      email: "",
      password: "",
      role: "PUBLIC",
    },
  });

  const { errors } = form.formState;
  const copy = STEP_COPY[step];
  const progress = (step / TOTAL_STEPS) * 100;

  // Étape 1 : on valide seulement nom / prénom / email, puis on passe à l'étape 2.
  // Aucun appel API ici, même si l'utilisateur appuie sur Entrée.
  const handleNext = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const isValid = await form.trigger(STEP_ONE_FIELDS, { shouldFocus: true });
    if (!isValid) return;

    setDirection(1);
    setStep(2);
  };

  const handleBack = () => {
    if (isLoading) return;
    setDirection(-1);
    setStep(1);
  };

  // Étape 2 : seule soumission qui déclenche l'inscription.
  const onSubmit = async (values: FormValues) => {
    if (step !== 2) return;

    setIsLoading(true);
    try {
      const { access_token, user } = await authService.register(values);

      // Connexion automatique : on stocke la session retournée par l'API
      setAuth(user, access_token);

      toast.success("Inscription réussie");
      router.replace("/memoires");
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de l'inscription");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial="hidden"
        animate="visible"
        variants={cardVariants}
        className="w-full"
      >
        <Card className="border-0 py-10 rounded-lg backdrop-blur-sm bg-background/10">
          <CardHeader className="space-y-2 text-center">
            <motion.div className="flex justify-center mb-4">
              <motion.div
                initial={{ rotate: -12, scale: 0.6, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200, damping: 14 }}
                className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center"
              >
                <GraduationCap className="h-6 w-6 text-primary" />
              </motion.div>
            </motion.div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-2"
              >
                <CardTitle className="text-2xl font-bold tracking-tight">
                  {copy.title}
                </CardTitle>
                <CardDescription>{copy.description}</CardDescription>
              </motion.div>
            </AnimatePresence>
          </CardHeader>

          {/* Progression + retour : entre la description et les champs */}
          <div className="px-6 space-y-2">
            <div className="flex h-8 items-center justify-between">
              <div>
                <AnimatePresence initial={false}>
                  {step === 2 && (
                    <motion.div
                      key="back"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleBack}
                        disabled={isLoading}
                        className="-ml-2 text-muted-foreground"
                      >
                        <ArrowLeft className="mr-1 h-4 w-4" />
                        Retour
                      </Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <span className="text-sm text-muted-foreground" aria-live="polite">
                Étape {step} sur {TOTAL_STEPS}
              </span>
            </div>
            <Progress
              value={progress}
              className="h-1.5"
              aria-label={`Étape ${step} sur ${TOTAL_STEPS}`}
            />
          </div>

          <CardContent>
            <AnimatePresence mode="wait" custom={direction}>
              {step === 1 ? (
                <motion.form
                  key="step-1"
                  onSubmit={handleNext}
                  noValidate
                  className="space-y-4"
                  variants={panelVariants}
                  custom={direction}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                >
                  <div className="grid grid-cols-2 gap-4">
                    <motion.div variants={itemVariants} custom={direction}>
                      <Field>
                        <FieldLabel htmlFor="nom">Nom</FieldLabel>
                        <Input
                          id="nom"
                          placeholder="Mark"
                          autoComplete="family-name"
                          {...form.register("nom")}
                        />
                        {errors.nom && <FieldError>{errors.nom.message}</FieldError>}
                      </Field>
                    </motion.div>
                    <motion.div variants={itemVariants} custom={direction}>
                      <Field>
                        <FieldLabel htmlFor="prenom">Prénom</FieldLabel>
                        <Input
                          id="prenom"
                          placeholder="Kowalsky"
                          autoComplete="given-name"
                          {...form.register("prenom")}
                        />
                        {errors.prenom && <FieldError>{errors.prenom.message}</FieldError>}
                      </Field>
                    </motion.div>
                  </div>

                  <motion.div variants={itemVariants} custom={direction}>
                    <Button type="submit" size="lg" className="w-full mt-6">
                      Continuer
                    </Button>
                  </motion.div>
                </motion.form>
              ) : (
                <motion.form
                  key="step-2"
                  onSubmit={form.handleSubmit(onSubmit)}
                  noValidate
                  className="space-y-4"
                  variants={panelVariants}
                  custom={direction}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                >
                  <motion.div variants={itemVariants} custom={direction}>
                    <Field>
                      <FieldLabel htmlFor="email">Email</FieldLabel>
                      <Input
                        id="email"
                        type="email"
                        placeholder="email@example.com"
                        autoComplete="email"
                        autoFocus
                        {...form.register("email")}
                      />
                      {errors.email && <FieldError>{errors.email.message}</FieldError>}
                    </Field>
                  </motion.div>

                  <motion.div variants={itemVariants} custom={direction}>
                    <Field>
                      <FieldLabel htmlFor="password">Mot de passe</FieldLabel>
                      <div className="relative">
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          {...form.register("password")}
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                          aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {errors.password && <FieldError>{errors.password.message}</FieldError>}
                    </Field>
                  </motion.div>

                  <motion.div
                    variants={itemVariants}
                    custom={direction}
                    className="space-y-4 rounded-lg border bg-muted/30 p-4"
                  >
                    <p className="flex gap-2 text-sm text-muted-foreground">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Vérifiez bien votre mot de passe : vous en aurez besoin pour vous
                        connecter.
                      </span>
                    </p>

                    <Button
                      type="submit"
                      size="lg"
                      className="w-full"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Inscription en cours...
                        </>
                      ) : (
                        "S'inscrire"
                      )}
                    </Button>
                  </motion.div>
                </motion.form>
              )}
            </AnimatePresence>
          </CardContent>

          <CardFooter className="flex justify-center">
            <p className="font-medium text-muted-foreground">
              Déjà un compte ?{" "}
              <Link href="/login" className="text-primary hover:underline">
                Se connecter
              </Link>
            </p>
          </CardFooter>
        </Card>
      </motion.div>
    </MotionConfig>
  );
}