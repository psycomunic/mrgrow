import {
  Baby, Car, CreditCard, Dumbbell, Gift, GraduationCap, HeartPulse, House, PartyPopper, PawPrint,
  Plane, Shirt, ShoppingCart, Smartphone, Tag, Utensils,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ICONES: Record<string, { rotulo: string; Icone: LucideIcon }> = {
  mercado: { rotulo: "Mercado", Icone: ShoppingCart },
  casa: { rotulo: "Casa", Icone: House },
  transporte: { rotulo: "Carro", Icone: Car },
  comida: { rotulo: "Comida", Icone: Utensils },
  saude: { rotulo: "Saúde", Icone: HeartPulse },
  lazer: { rotulo: "Festa", Icone: PartyPopper },
  roupa: { rotulo: "Roupa", Icone: Shirt },
  estudo: { rotulo: "Estudo", Icone: GraduationCap },
  viagem: { rotulo: "Viagem", Icone: Plane },
  pet: { rotulo: "Pet", Icone: PawPrint },
  filhos: { rotulo: "Filhos", Icone: Baby },
  celular: { rotulo: "Celular", Icone: Smartphone },
  presente: { rotulo: "Presente", Icone: Gift },
  academia: { rotulo: "Academia", Icone: Dumbbell },
  cartao: { rotulo: "Cartão", Icone: CreditCard },
  outros: { rotulo: "Outros", Icone: Tag },
};

export function IconeCategoria({ nome, className }: { nome?: string; className?: string }) {
  const { Icone } = ICONES[nome ?? "outros"] ?? ICONES.outros;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl bg-nevoa text-acento-forte",
        className,
      )}
    >
      <Icone className="size-5" />
    </span>
  );
}
