"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { GraphEdgeType, GraphNode } from "@/types/graph";
import {
  NODE_COLORS,
  NODE_TYPE_SINGULAR,
  relationLabel,
} from "./graph-config";

export interface NodeLink {
  node: GraphNode;
  edgeType: GraphEdgeType;
}

interface GraphNodePanelProps {
  node: GraphNode;
  links: NodeLink[];
  onSelect: (id: string) => void;
  onClose: () => void;
  onOpenMemoire: (id: string) => void;
}

export function GraphNodePanel({
  node,
  links,
  onSelect,
  onClose,
  onOpenMemoire,
}: GraphNodePanelProps) {
  // Réduit = seul l'en-tête reste visible ; la sélection du nœud n'est pas touchée
  const [collapsed, setCollapsed] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, GraphNode[]>();
    for (const { node: other, edgeType } of links) {
      const label = relationLabel(node.type, edgeType);
      const list = map.get(label);
      if (list) list.push(other);
      else map.set(label, [other]);
    }
    return [...map.entries()];
  }, [node.type, links]);

  const d = node.data;
  const subtitle =
    node.type === "memoire"
      ? [d.typeDiplome, d.anneeSoutenance].filter(Boolean).join(", ")
      : node.type === "universite"
        ? String(d.nom ?? "")
        : node.type === "encadreur"
          ? String(d.titre ?? "")
          : "";

  return (
    <Card className="pointer-events-auto flex max-h-full min-h-0 flex-col gap-0 bg-background py-0 shadow-lg backdrop-blur-none">
      <CardHeader className="gap-1 px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: NODE_COLORS[node.type] }}
            />
            {NODE_TYPE_SINGULAR[node.type]}
          </div>
          <div className="-mr-2 -mt-2 flex">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Déplier le panneau" : "Réduire le panneau"}
              title={collapsed ? "Déplier" : "Réduire"}
            >
              {collapsed ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onClose}
              aria-label="Fermer le panneau"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <CardTitle className="text-base leading-snug">{node.label}</CardTitle>
        {node.type === "memoire" && d.auteur ? (
          <CardDescription>{String(d.auteur)}</CardDescription>
        ) : null}
        {subtitle && <CardDescription>{subtitle}</CardDescription>}
      </CardHeader>

      {/* Animation de repli : la rangée de la grille passe de 1fr à 0fr,
          le bord bas du panneau remonte vers l'en-tête */}
      <div
        aria-hidden={collapsed}
        className={cn(
          "grid min-h-0 flex-1 transition-[grid-template-rows,visibility] duration-300 ease-in-out",
          collapsed ? "invisible grid-rows-[0fr]" : "visible grid-rows-[1fr]",
        )}
      >
        <div className="flex min-h-0 flex-col overflow-hidden">
          <ScrollArea className="min-h-0 flex-1 [&>[data-radix-scroll-area-viewport]>div]:block!">
            <CardContent className="flex flex-col gap-4 px-4 pb-4">
              {node.type === "memoire" && (
                <Button size="sm" onClick={() => onOpenMemoire(String(d.refId))}>
                  Ouvrir le mémoire
                </Button>
              )}

              {groups.map(([label, nodes]) => (
                <section key={label} className="space-y-1.5">
                  <h3 className="text-sm font-medium">
                    {label} ({nodes.length})
                  </h3>

                  <ScrollArea className="*:data-radix-scroll-area-viewport:max-h-64 [&>[data-radix-scroll-area-viewport]>div]:block!">
                    <ul className="space-y-0.5 pr-3">
                      {nodes.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => onSelect(n.id)}
                            className="w-full rounded-md px-2.5 py-1 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                          >
                            <span className="line-clamp-2">{n.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </ScrollArea>
                </section>
              ))}
            </CardContent>
          </ScrollArea>
        </div>
      </div>
    </Card>
  );
}