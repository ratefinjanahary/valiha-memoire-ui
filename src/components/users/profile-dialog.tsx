"use client";

import { useEffect, useState } from "react";
import { Pencil, User as UserIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { ProfileInfoPanel } from "@/components/users/profile-info-panel";
import { EditProfileForm } from "@/components/users/edit-profile-form";
import { DeleteAccountSection } from "@/components/users/delete-account-section";

type Tab = "info" | "edit";

const TABS: { id: Tab; label: string; icon: typeof UserIcon }[] = [
  { id: "info", label: "Infos sur le profil", icon: UserIcon },
  { id: "edit", label: "Modifier mes informations", icon: Pencil },
];

interface ProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileDialog({ open, onOpenChange }: ProfileDialogProps) {
  const [tab, setTab] = useState<Tab>("info");
  const [busy, setBusy] = useState(false);

  // Toujours rouvrir sur l'onglet Infos
  useEffect(() => {
    if (open) setTab("info");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="flex h-[600px] max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b px-6 py-4 pr-12">
          <DialogTitle>Mon profil</DialogTitle>
          <DialogDescription className="sr-only">
            Consulter ou modifier les informations de votre compte.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="Sections du profil"
            className="flex shrink-0 gap-1 overflow-x-auto border-b p-3 md:w-60 md:flex-col md:border-b-0 md:border-r"
          >
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition-colors",
                  tab === id
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            ))}
          </nav>

          <ScrollArea className="min-h-0 flex-1">
            <div className="p-6">
              {/* Les deux panneaux restent montés : changer d'onglet ne perd pas la saisie */}
              <div className={cn(tab !== "info" && "hidden")}>
                <ProfileInfoPanel onEdit={() => setTab("edit")} />
              </div>

              <div className={cn("space-y-8", tab !== "edit" && "hidden")}>
                <EditProfileForm
                  onSaved={() => setTab("info")}
                  onCancel={() => setTab("info")}
                  onBusyChange={setBusy}
                />
                <DeleteAccountSection
                  onBusyChange={setBusy}
                  onDeleted={() => onOpenChange(false)}
                />
              </div>
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}