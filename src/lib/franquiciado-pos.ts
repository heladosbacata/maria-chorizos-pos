import {
  fechaColombia,
  finDiaColombiaMs,
  mediodiaColombiaDesdeYmd,
  ymdColombia,
} from "@/lib/fecha-colombia";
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

const CLAVES_VENCIMIENTO_CONTRATO = [
  "FECHA VENCIMIENTO CONTRATO",
  "FECHA_VENCIMIENTO_CONTRATO",
  "FECHA VENCIMIENTO",
  "VENCIMIENTO CONTRATO",
  "VENCIMIENTO_CONTRATO",
];

function ymdValido(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Fecha de calendario YYYY-MM-DD. DD/MM/YYYY se interpreta como en Colombia. */
export function fechaContratoAYmd(valor: unknown): string | null {
  if (valor == null) return null;
  if (typeof valor === "number" && Number.isFinite(valor)) {
    const ms = valor < 1e12 ? valor * 1000 : valor;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return ymdColombia(d);
  }
  const s = typeof valor === "string" ? valor.trim() : String(valor).trim();
  if (!s) return null;

  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return ymdValido(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (a > 12) return ymdValido(year, b, a);
    if (b > 12) return ymdValido(year, a, b);
    return ymdValido(year, b, a);
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return ymdColombia(parsed);
  return null;
}

/** Vencimiento del contrato del franquiciado (hoja ID_Franquiciados). */
export function fechaVencimientoContratoDesdeFicha(
  ficha: FranquiciadoFicha | null | undefined
): string | null {
  if (!ficha || typeof ficha !== "object") return null;
  const buscadas = new Set(CLAVES_VENCIMIENTO_CONTRATO.map(claveFicha));
  for (const [key, val] of Object.entries(ficha)) {
    if (!buscadas.has(claveFicha(key))) continue;
    const ymd = fechaContratoAYmd(val);
    if (ymd) return ymd;
  }
  return null;
}

function fechaLargaContrato(ymd: string): string {
  return fechaColombia(mediodiaColombiaDesdeYmd(ymd), {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Mensaje de renovación del POS alineado a la fecha de vencimiento del contrato. */
export function mensajeRenovacionPos(fechaVencimientoYmd: string | null | undefined): string | null {
  const ymd = fechaVencimientoYmd?.trim().slice(0, 10) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const fin = mediodiaColombiaDesdeYmd(ymd);
  const hoy = mediodiaColombiaDesdeYmd(ymdColombia());
  if (Number.isNaN(fin.getTime()) || Number.isNaN(hoy.getTime())) return null;
  const dias = Math.round((fin.getTime() - hoy.getTime()) / 86_400_000);
  const fecha = fechaLargaContrato(ymd);
  if (dias < 0) {
    return `Renovación del POS: el contrato de este franquiciado venció el ${fecha}. Corresponde renovar el servicio.`;
  }
  if (dias === 0) {
    return `Renovación del POS: el contrato de este franquiciado vence hoy, ${fecha}.`;
  }
  if (dias === 1) {
    return `Renovación del POS: el contrato de este franquiciado vence mañana, ${fecha}. Queda 1 día.`;
  }
  return `Renovación del POS: el contrato de este franquiciado vence el ${fecha}. Quedan ${dias} días.`;
}

export const HORAS_GRACIA_CONTRATO_VENCIDO = 48;
export const MS_HORA_TRABAJO_AVISO_CONTRATO = 60 * 60 * 1000;
/** Solo esta vez: los contratos ya vencidos empiezan las 48 horas el 22/12/2026 a las 12:57 COT. */
export const INICIO_GRACIA_UNICA_CONTRATOS_VENCIDOS_MS = new Date("2026-12-22T12:57:00-05:00").getTime();

export type PlazoSuspensionContrato = {
  vencido: boolean;
  limiteMs: number;
  restanteMs: number;
  horas: number;
  minutos: number;
};

/**
 * El contrato vence al terminar el día de la fecha. Luego hay 48 horas.
 * Solo esta vez, si ya estaba vencido al iniciar la gracia única, esas 48 horas cuentan desde ese inicio.
 */
export function plazoSuspensionContratoVencido(
  fechaVencimientoYmd: string | null | undefined,
  ahoraMs: number = Date.now()
): PlazoSuspensionContrato | null {
  const ymd = fechaVencimientoYmd?.trim().slice(0, 10) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const finContratoMs = finDiaColombiaMs(ymd);
  if (!Number.isFinite(finContratoMs)) return null;
  const vencido = ahoraMs > finContratoMs;
  const yaVencidoAlInicio =
    finContratoMs < INICIO_GRACIA_UNICA_CONTRATOS_VENCIDOS_MS;
  const inicioGraciaMs = yaVencidoAlInicio
    ? INICIO_GRACIA_UNICA_CONTRATOS_VENCIDOS_MS
    : finContratoMs;
  const limiteMs = inicioGraciaMs + HORAS_GRACIA_CONTRATO_VENCIDO * 60 * 60 * 1000;
  const restanteMs = Math.max(0, limiteMs - ahoraMs);
  const horas = Math.floor(restanteMs / 3_600_000);
  const minutos = Math.floor((restanteMs % 3_600_000) / 60_000);
  return { vencido, limiteMs, restanteMs, horas, minutos };
}

export function textoContadorSuspensionContrato(plazo: PlazoSuspensionContrato): string {
  if (plazo.restanteMs <= 0) {
    return "El plazo de 48 horas ya terminó. El sistema POS queda sujeto a suspensión.";
  }
  if (plazo.horas <= 0) {
    const min = plazo.minutos === 1 ? "1 minuto" : `${plazo.minutos} minutos`;
    return `Quedan ${min} antes de que se deshabilite el sistema.`;
  }
  const horasTxt = plazo.horas === 1 ? "1 hora" : `${plazo.horas} horas`;
  const minTxt = plazo.minutos === 1 ? "1 minuto" : `${plazo.minutos} minutos`;
  return `Quedan ${horasTxt} y ${minTxt} antes de que se deshabilite el sistema.`;
}

export function claveAvisoContratoVencido(puntoVenta: string): string {
  return `pos-geb-aviso-contrato-vencido:v3:${puntoVenta.trim()}`;
}

/** El aviso vuelve a salir cada hora de trabajo. */
export function debeMostrarAvisoContratoVencido(
  ultimoAvisoMs: number | null,
  ahoraMs: number = Date.now()
): boolean {
  if (ultimoAvisoMs == null || !Number.isFinite(ultimoAvisoMs) || ultimoAvisoMs <= 0) return true;
  return ahoraMs - ultimoAvisoMs >= MS_HORA_TRABAJO_AVISO_CONTRATO;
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
