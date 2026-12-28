"use client";

import {
  BarChart3, Building2, CircleCheckBig, CircleDollarSign, Clapperboard, FileBarChart, FileText, Filter,
  FolderKanban, LayoutDashboard, Link2, PiggyBank, Plug, Settings, Users, Wallet, Zap,
  type LucideIcon,
} from "lucide-react";

const MAPA: Record<string, LucideIcon> = {
  LayoutDashboard, BarChart3, FolderKanban, CircleCheckBig, Clapperboard, Filter, Building2,
  FileText, CircleDollarSign, Wallet, Plug, Zap, FileBarChart, Users, Settings, Link2, PiggyBank,
};

export function Icone({ nome, className }: { nome: string; className?: string }) {
  const Componente = MAPA[nome] ?? LayoutDashboard;
  return <Componente className={className} />;
}
