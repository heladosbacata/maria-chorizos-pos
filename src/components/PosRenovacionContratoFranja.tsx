"use client";

import { mensajeRenovacionPos } from "@/lib/franquiciado-pos";

type Props = {
  fechaVencimientoYmd: string | null;
};

function IconoAlertaPremium() {
  return (
    <span
      className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#FFF3C4] bg-gradient-to-br from-[#5A3A00] via-[#3A2A00] to-[#1C1408] shadow-[0_4px_10px_rgba(58,42,0,0.35),inset_0_1px_0_rgba(255,236,170,0.45)]"
      aria-hidden
    >
      <span className="pointer-events-none absolute inset-[3px] rounded-full border border-[#FFC81C]/70" />
      <svg viewBox="0 0 24 24" className="relative h-4 w-4" fill="none">
        <path
          d="M12 3.4 21.2 19.4H2.8L12 3.4Z"
          fill="#FFC81C"
          stroke="#FFE9A0"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M12 9.1v4.4" stroke="#3A2A00" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="12" cy="16.2" r="1" fill="#3A2A00" />
      </svg>
    </span>
  );
}

/** Franja amarilla de renovación del POS, debajo de los retos de caja. */
export default function PosRenovacionContratoFranja({ fechaVencimientoYmd }: Props) {
  const mensaje = mensajeRenovacionPos(fechaVencimientoYmd);
  if (!mensaje) return null;

  return (
    <div
      role="status"
      className="mt-3 flex items-center justify-center gap-2.5 rounded-xl border border-[#E0B000] bg-[#FFC81C] px-4 py-2.5 text-center text-sm font-bold leading-snug text-[#3A2A00] shadow-[0_8px_20px_-12px_rgba(120,80,0,0.55)] sm:text-[15px]"
    >
      <IconoAlertaPremium />
      <span>{mensaje}</span>
    </div>
  );
}
