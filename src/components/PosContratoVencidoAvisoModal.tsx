"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  claveAvisoContratoVencido,
  debeMostrarAvisoContratoVencido,
  plazoSuspensionContratoVencido,
  textoContadorSuspensionContrato,
} from "@/lib/franquiciado-pos";

type Props = {
  activo: boolean;
  puntoVenta: string;
  fechaVencimientoYmd: string | null;
};

function leerUltimoAviso(puntoVenta: string): number | null {
  try {
    const raw = localStorage.getItem(claveAvisoContratoVencido(puntoVenta));
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function guardarUltimoAviso(puntoVenta: string, ahoraMs: number) {
  try {
    localStorage.setItem(claveAvisoContratoVencido(puntoVenta), String(ahoraMs));
  } catch {
    /* El aviso igual se muestra en esta sesión. */
  }
}

/** Popup de contrato vencido: 48 horas para pagar y contador hasta la suspensión. */
export default function PosContratoVencidoAvisoModal({
  activo,
  puntoVenta,
  fechaVencimientoYmd,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [ahoraMs, setAhoraMs] = useState(() => Date.now());

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!activo || !puntoVenta.trim() || !fechaVencimientoYmd) {
      setAbierto(false);
      return;
    }

    const revisar = () => {
      const ahora = Date.now();
      setAhoraMs(ahora);
      const plazo = plazoSuspensionContratoVencido(fechaVencimientoYmd, ahora);
      if (!plazo?.vencido) {
        setAbierto(false);
        return;
      }
      if (abierto) return;
      if (!debeMostrarAvisoContratoVencido(leerUltimoAviso(puntoVenta), ahora)) return;
      setAbierto(true);
    };

    revisar();
    const id = window.setInterval(revisar, 30_000);
    return () => window.clearInterval(id);
  }, [activo, abierto, fechaVencimientoYmd, puntoVenta]);

  useEffect(() => {
    if (!abierto) return;
    const id = window.setInterval(() => setAhoraMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [abierto]);

  const plazo = plazoSuspensionContratoVencido(fechaVencimientoYmd, ahoraMs);
  if (!mounted || !abierto || !plazo?.vencido) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[240] flex items-center justify-center bg-black/55 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aviso-contrato-vencido-titulo"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E0B000] bg-[#FFF8E6] p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.55)]">
        <div className="flex items-center gap-2.5">
          <span
            className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#FFF3C4] bg-gradient-to-br from-[#5A3A00] via-[#3A2A00] to-[#1C1408] shadow-[0_4px_10px_rgba(58,42,0,0.35),inset_0_1px_0_rgba(255,236,170,0.45)]"
            aria-hidden
          >
            <span className="pointer-events-none absolute inset-[3px] rounded-full border border-[#FFC81C]/70" />
            <svg viewBox="0 0 24 24" className="relative h-[18px] w-[18px]" fill="none">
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
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-[#8A5A00]">
            Contrato vencido
          </p>
        </div>
        <h2
          id="aviso-contrato-vencido-titulo"
          className="mt-2 text-xl font-black leading-snug text-[#3A2A00]"
        >
          Tiene 48 horas para ponerse al día
        </h2>
        <p className="mt-3 text-sm font-semibold leading-relaxed text-[#4A3810]">
          El contrato del sistema POS está vencido. Tiene 48 horas para ponerse al día con el pago
          del sistema POS. Si no se pone al día, el sistema será suspendido en 48 horas máximo.
        </p>
        <div className="mt-4 rounded-xl border border-[#E0B000] bg-[#FFC81C] px-4 py-3 text-center">
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-[#5A3E00]">
            Tiempo restante
          </p>
          <p className="mt-1 text-3xl font-black tabular-nums text-[#3A2A00]">
            {plazo.restanteMs <= 0
              ? "0 horas"
              : plazo.horas > 0
                ? `${plazo.horas} h ${String(plazo.minutos).padStart(2, "0")} min`
                : `${plazo.minutos} min`}
          </p>
          <p className="mt-1 text-sm font-bold leading-snug text-[#3A2A00]">
            {textoContadorSuspensionContrato(plazo)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            guardarUltimoAviso(puntoVenta, Date.now());
            setAbierto(false);
          }}
          className="mt-4 w-full rounded-xl bg-[#3A2A00] px-4 py-2.5 text-sm font-black text-[#FFF8E6]"
        >
          Entendido
        </button>
      </div>
    </div>,
    document.body
  );
}
