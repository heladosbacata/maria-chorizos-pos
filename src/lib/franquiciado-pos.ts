import { auth } from "@/lib/firebase";
import type { TicketVentaPayload } from "@/types/impresion-pos";

/**
 * Ficha de franquiciado devuelta por el WMS (campos flexibles).
 */
export type FranquiciadoFicha = Record<string, unknown>;

export interface FranquiciadoResult {
  ok: boolean;
  franquiciado?: FranquiciadoFicha | null;
  message?: string;
}

/**
 * Obtiene la ficha del franquiciado del punto de venta desde el WMS vía proxy del POS.
 */
export async function getFranquiciadoPorPuntoVenta(
  puntoVenta: string,
  idToken?: string | null
): Promise<FranquiciadoResult> {
  const pv = puntoVenta.trim();
  if (!pv) {
    return { ok: false, message: "No hay punto de venta seleccionado." };
  }

  const url = `/api/franquiciado_por_pv?puntoVenta=${encodeURIComponent(pv)}`;
  const headers: HeadersInit = {};
  if (idToken) headers.Authorization = `Bearer ${idToken}`;

  try {
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        ok: false,
        message: data?.message || data?.error || `Error ${res.status}`,
      };
    }

    if (data && data.ok === false) {
      return {
        ok: false,
        message: data.message ?? "No se pudo cargar la ficha del franquiciado.",
      };
    }

    let ficha: FranquiciadoFicha | null = null;
    if (data?.franquiciado && typeof data.franquiciado === "object" && !Array.isArray(data.franquiciado)) {
      ficha = data.franquiciado as FranquiciadoFicha;
    } else if (data?.data && typeof data.data === "object" && !Array.isArray(data.data)) {
      ficha = data.data as FranquiciadoFicha;
    } else if (typeof data === "object" && data !== null && !Array.isArray(data)) {
      const skip = new Set(["ok", "message", "error"]);
      const rest: FranquiciadoFicha = {};
      for (const [k, v] of Object.entries(data)) {
        if (!skip.has(k)) rest[k] = v;
      }
      if (Object.keys(rest).length > 0) ficha = rest;
    }

    return { ok: true, franquiciado: ficha };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error de red";
    return { ok: false, message: msg };
  }
}

const EMAIL_KEYS = [
  "email",
  "correo",
  "CORREO",
  "Correo",
  "correoElectronico",
  "emailFranquiciado",
  "correoFranquiciado",
  "EMAIL_APP",
  "Email_App",
  "eMail",
  "mail",
] as const;

function pareceEmailValido(s: string): boolean {
  const t = s.trim();
  return t.length > 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
}

/** Primer correo reconocido en la ficha (ID_Franquiciados / WMS): claves camelCase o encabezados de hoja. */
export function emailDesdeFichaFranquiciado(
  ficha: FranquiciadoFicha | null | undefined
): string | null {
  if (!ficha || typeof ficha !== "object") return null;
  for (const k of EMAIL_KEYS) {
    const v = ficha[k];
    if (typeof v === "string" && pareceEmailValido(v)) {
      return v.trim();
    }
  }
  const u = ficha.usuario;
  if (u && typeof u === "object" && !Array.isArray(u)) {
    const o = u as Record<string, unknown>;
    for (const k of EMAIL_KEYS) {
      const v = o[k];
      if (typeof v === "string" && pareceEmailValido(v)) {
        return v.trim();
      }
    }
  }
  for (const [key, val] of Object.entries(ficha)) {
    if (typeof val !== "string" || !pareceEmailValido(val)) continue;
    const kn = String(key).replace(/\s+/g, "_").toUpperCase();
    if (/CONTRASE|PASSWORD|PASS_|SECRET|TOKEN|API_KEY/i.test(kn)) continue;
    if (/(CORREO|EMAIL|MAIL)/.test(kn)) {
      return val.trim();
    }
  }
  return null;
}

function claveFicha(key: string): string {
  return key
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function textoFicha(ficha: FranquiciadoFicha, claves: string[]): string {
  const buscadas = new Set(claves.map(claveFicha));
  for (const [key, val] of Object.entries(ficha)) {
    if (!buscadas.has(claveFicha(key))) continue;
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number" && Number.isFinite(val)) return String(val);
  }
  return "";
}

/** Nombre y documento del franquiciado para la tirilla (hoja ID_Franquiciados). */
export function datosTirillaDesdeFichaFranquiciado(
  ficha: FranquiciadoFicha | null | undefined
): { nombre: string; documento: string } | null {
  if (!ficha || typeof ficha !== "object") return null;
  const nombre = textoFicha(ficha, [
    "NOMBRE FRANQUICIADO",
    "NOMBRE_FRANQUICIADO",
    "FRANQUICIADO",
    "RAZON SOCIAL",
    "RAZON_SOCIAL",
    "NOMBRE",
  ]);
  const documento = textoFicha(ficha, [
    "NIT",
    "NIT FRANQUICIADO",
    "DOCUMENTO",
    "CEDULA",
    "CC",
    "NUMERO DOCUMENTO",
  ]);
  if (!nombre && !documento) return null;
  return { nombre, documento };
}

const CACHE_TIRILLA_MS = 10 * 60 * 1000;
let cacheTirilla: { puntoVenta: string; nombre: string; documento: string; at: number } | null = null;

/** Completa nombre y documento del franquiciado si la tirilla todavía no los trae. */
export async function completarDatosFranquiciadoTicket(
  ticket: TicketVentaPayload
): Promise<TicketVentaPayload> {
  if (ticket.franquiciadoNombre?.trim() && ticket.franquiciadoDocumento?.trim()) return ticket;
  const puntoVenta = ticket.puntoVenta.trim();
  if (!puntoVenta || typeof window === "undefined") return ticket;

  const ahora = Date.now();
  let datos =
    cacheTirilla && cacheTirilla.puntoVenta === puntoVenta && ahora - cacheTirilla.at < CACHE_TIRILLA_MS
      ? { nombre: cacheTirilla.nombre, documento: cacheTirilla.documento }
      : null;
  if (!datos) {
    const token = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!token) return ticket;
    const r = await getFranquiciadoPorPuntoVenta(puntoVenta, token);
    const extraido = r.ok ? datosTirillaDesdeFichaFranquiciado(r.franquiciado) : null;
    if (!extraido) return ticket;
    datos = extraido;
    cacheTirilla = { puntoVenta, nombre: extraido.nombre, documento: extraido.documento, at: ahora };
  }

  return {
    ...ticket,
    ...(!ticket.franquiciadoNombre?.trim() && datos.nombre ? { franquiciadoNombre: datos.nombre } : {}),
    ...(!ticket.franquiciadoDocumento?.trim() && datos.documento
      ? { franquiciadoDocumento: datos.documento }
      : {}),
  };
}

export function formatoEtiquetaFicha(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .replace(/^./, (s) => s.toUpperCase())
    .trim();
}
