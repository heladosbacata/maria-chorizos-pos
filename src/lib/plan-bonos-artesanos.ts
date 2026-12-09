/**
 * Plan de bonos artesanos — borrador v1.
 * Metas por venta del turno/día en el punto de venta.
 */

export type PlanBonosMetaId = "bronce_500" | "plata_700" | "ambar_800" | "oro_1000";

export type PlanBonosMeta = {
  id: PlanBonosMetaId;
  umbralCOP: number;
  bonoCOP: number;
  etiqueta: string;
  tono: "bronce" | "plata" | "ambar" | "oro";
};

export const PLAN_BONOS_ARTESANOS_METAS: readonly PlanBonosMeta[] = [
  {
    id: "bronce_500",
    umbralCOP: 500_000,
    bonoCOP: 10_000,
    etiqueta: "Meta bronce",
    tono: "bronce",
  },
  {
    id: "plata_700",
    umbralCOP: 700_000,
    bonoCOP: 20_000,
    etiqueta: "Meta plata",
    tono: "plata",
  },
  {
    id: "ambar_800",
    umbralCOP: 800_000,
    bonoCOP: 30_000,
    etiqueta: "Meta ámbar",
    tono: "ambar",
  },
  {
    id: "oro_1000",
    umbralCOP: 1_000_000,
    bonoCOP: 100_000,
    etiqueta: "Bono de oro",
    tono: "oro",
  },
] as const;

/** Escala visual de la barra (tope del oro). */
export const PLAN_BONOS_ESCALA_MAX_COP = 1_000_000;

/** Desde esta fecha (Colombia) los bonos empiezan a sumar en billetera e historial. */
export const PLAN_BONOS_INICIO_YMD = "2026-10-23";

export function planBonosYaIniciado(ymd: string): boolean {
  const y = ymd.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(y)) return false;
  return y >= PLAN_BONOS_INICIO_YMD;
}

export const COL_PLAN_BONOS_ARTESANOS = "posPlanBonosArtesanos";

/** Emojis disponibles para felicitar un logro desde otros POS. */
export const PLAN_BONOS_EMOJIS_FELICITAR = ["👏", "🔥", "💪", "🎉", "❤️", "🏆", "⭐", "🙌"] as const;
export type PlanBonosEmojiFelicitar = (typeof PLAN_BONOS_EMOJIS_FELICITAR)[number];

/** emoji → uids que felicitaron */
export type PlanBonosReacciones = Record<string, string[]>;

export type PlanBonosLogroPublicado = {
  id: string;
  metaId: PlanBonosMetaId;
  umbralCOP: number;
  bonoCOP: number;
  etiqueta: string;
  tono: PlanBonosMeta["tono"];
  puntoVenta: string;
  ventaAlcanzada: number;
  ymd: string;
  createdAtMs: number;
  uid?: string;
  artesanoNombre?: string;
  reacciones?: PlanBonosReacciones;
};

export function esEmojiFelicitarPlanBonos(emoji: string): emoji is PlanBonosEmojiFelicitar {
  return (PLAN_BONOS_EMOJIS_FELICITAR as readonly string[]).includes(emoji);
}

export function totalReaccionesPlanBonos(reacciones?: PlanBonosReacciones | null): number {
  if (!reacciones) return 0;
  return Object.values(reacciones).reduce((s, uids) => s + (Array.isArray(uids) ? uids.length : 0), 0);
}

const STORAGE_PREFIX = "pos_plan_bonos_artesanos_v1";

/** Evento DOM: la billetera de bonos artesanos cambió (misma pestaña). */
export const EVENT_PLAN_BONOS_BILLETERA = "pos-plan-bonos-billetera";
/** Evento DOM: historial / cancelaciones del franquiciado. */
export const EVENT_PLAN_BONOS_HISTORIAL = "pos-plan-bonos-historial";

export type BilleteraItemArtesanos = {
  /** `${ymd}:${metaId}` — idempotente por día y meta. */
  key: string;
  metaId: PlanBonosMetaId;
  ymd: string;
  bonoCOP: number;
  etiqueta: string;
  tono: PlanBonosMeta["tono"];
  artesanoNombre?: string;
};

export type BilleteraArtesanosEstado = {
  quincenaId: string;
  items: BilleteraItemArtesanos[];
  totalCOP: number;
};

/** Registro histórico (todas las quincenas) para el franquiciado. */
export type HistorialBonoArtesanos = {
  id: string;
  key: string;
  metaId: PlanBonosMetaId;
  ymd: string;
  quincenaId: string;
  bonoCOP: number;
  etiqueta: string;
  tono: PlanBonosMeta["tono"];
  artesanoNombre: string;
  cancelado: boolean;
  canceladoAtMs?: number;
  registradoAtMs: number;
};

export function metaPorId(id: string): PlanBonosMeta | undefined {
  return PLAN_BONOS_ARTESANOS_METAS.find((m) => m.id === id);
}

/**
 * Quincena laboral Colombia: Q1 = días 1–15, Q2 = 16–fin de mes.
 * Al cambiar de quincena la billetera vuelve a cero (pago quincenal).
 */
export function idQuincenaColombia(ymd: string): string {
  const t = ymd.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return "invalid";
  const day = Number(t.slice(8, 10));
  const ym = t.slice(0, 7);
  return `${ym}-Q${day <= 15 ? "1" : "2"}`;
}

function ultimoDiaMesYmd(ym: string): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return `${ym}-28`;
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(d).padStart(2, "0")}`;
}

export function rangoEtiquetaQuincena(ymd: string): { desde: string; hasta: string; etiquetaCorta: string } {
  const t = ymd.trim();
  const ym = t.slice(0, 7);
  const day = Number(t.slice(8, 10));
  const mesCorto = (() => {
    try {
      return new Intl.DateTimeFormat("es-CO", { month: "short", timeZone: "America/Bogota" }).format(
        new Date(`${ym}-15T12:00:00-05:00`)
      );
    } catch {
      return ym;
    }
  })();
  if (day <= 15) {
    return { desde: `${ym}-01`, hasta: `${ym}-15`, etiquetaCorta: `1–15 ${mesCorto}` };
  }
  const hasta = ultimoDiaMesYmd(ym);
  const diaFin = hasta.slice(8, 10);
  return { desde: `${ym}-16`, hasta, etiquetaCorta: `16–${diaFin} ${mesCorto}` };
}

function storageKeyBilletera(puntoVenta: string): string {
  const pv = puntoVenta.trim().toLowerCase() || "sin-pv";
  return `${STORAGE_PREFIX}:billetera:${pv}`;
}

function emitirBilleteraChanged(puntoVenta: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(EVENT_PLAN_BONOS_BILLETERA, { detail: { puntoVenta: puntoVenta.trim() } })
  );
}

function emitirHistorialChanged(puntoVenta: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(EVENT_PLAN_BONOS_HISTORIAL, { detail: { puntoVenta: puntoVenta.trim() } })
  );
}

function storageKeyHistorial(puntoVenta: string): string {
  const pv = puntoVenta.trim().toLowerCase() || "sin-pv";
  return `${STORAGE_PREFIX}:historial:${pv}`;
}

function leerHistorialCrudo(puntoVenta: string): HistorialBonoArtesanos[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKeyHistorial(puntoVenta));
    if (!raw) return [];
    const data = JSON.parse(raw) as { items?: HistorialBonoArtesanos[] };
    if (!Array.isArray(data.items)) return [];
    return data.items.filter((it) => it && typeof it.id === "string" && typeof it.bonoCOP === "number");
  } catch {
    return [];
  }
}

function guardarHistorialCrudo(puntoVenta: string, items: HistorialBonoArtesanos[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKeyHistorial(puntoVenta), JSON.stringify({ items }));
    emitirHistorialChanged(puntoVenta);
  } catch {
    /* ignore */
  }
}

export function listarHistorialBonosArtesanos(puntoVenta: string): HistorialBonoArtesanos[] {
  const pv = puntoVenta.trim();
  const items = leerHistorialCrudo(pv);
  // Migración suave: bonos que solo estaban en la billetera quincenal.
  const bill = leerBilleteraCruda(pv);
  if (bill?.items?.length) {
    const billItems = compactarItemsBilletera(bill.items);
    if (billItems.length !== bill.items.length) {
      guardarBilleteraCruda(pv, { quincenaId: bill.quincenaId, items: billItems });
    }
    let changed = false;
    for (const it of billItems) {
      if (items.some((h) => h.key === it.key)) continue;
      const meta = metaPorId(it.metaId);
      if (!meta) continue;
      items.push({
        id: `${pv.toLowerCase().replace(/\s+/g, "_").slice(0, 40)}_${it.key}`,
        key: it.key,
        metaId: it.metaId,
        ymd: it.ymd,
        quincenaId: bill.quincenaId,
        bonoCOP: it.bonoCOP,
        etiqueta: it.etiqueta || meta.etiqueta,
        tono: it.tono || meta.tono,
        artesanoNombre: it.artesanoNombre?.trim() || "Artesano del turno",
        cancelado: false,
        registradoAtMs: Date.now(),
      });
      changed = true;
    }
    if (changed) guardarHistorialCrudo(pv, items);
  }
  const compacto = compactarHistorialMetaMasAlta(items);
  if (compacto.length !== items.length) guardarHistorialCrudo(pv, compacto);
  return [...compacto]
    .filter((it) => planBonosYaIniciado(it.ymd))
    .sort((a, b) => {
      if (a.ymd !== b.ymd) return b.ymd.localeCompare(a.ymd);
      return (b.registradoAtMs || 0) - (a.registradoAtMs || 0);
    });
}

export function etiquetaQuincenaDesdeId(quincenaId: string): string {
  const m = /^(\d{4}-\d{2})-Q([12])$/.exec(quincenaId.trim());
  if (!m) return quincenaId;
  const ym = m[1];
  const q = m[2];
  const ymdRef = q === "1" ? `${ym}-01` : `${ym}-16`;
  return rangoEtiquetaQuincena(ymdRef).etiquetaCorta;
}

/**
 * Marca (o desmarca) un bono como ya cancelado/pagado por el franquiciado.
 * Si está en la quincena actual, también ajusta la billetera.
 */
export function marcarBonoArtesanosCancelado(
  puntoVenta: string,
  bonoId: string,
  cancelado: boolean,
  ymdHoy: string
): HistorialBonoArtesanos[] {
  const pv = puntoVenta.trim();
  if (!pv || !bonoId.trim()) return listarHistorialBonosArtesanos(pv);
  const items = leerHistorialCrudo(pv);
  const next = bonosSoloMetaMasAltaPorArtesanoDia(
    items.map((it) => {
      if (it.id !== bonoId) return it;
      return {
        ...it,
        cancelado,
        canceladoAtMs: cancelado ? Date.now() : undefined,
      };
    })
  );
  guardarHistorialCrudo(pv, next);

  const qHoy = idQuincenaColombia(ymdHoy);
  const billetera = leerBilleteraCruda(pv);
  if (billetera && billetera.quincenaId === qHoy) {
    const pendientes = next.filter((it) => it.quincenaId === qHoy && !it.cancelado);
    guardarBilleteraCruda(pv, {
      quincenaId: qHoy,
      items: pendientes.map((it) => ({
        key: it.key,
        metaId: it.metaId,
        ymd: it.ymd,
        bonoCOP: it.bonoCOP,
        etiqueta: it.etiqueta,
        tono: it.tono,
        artesanoNombre: it.artesanoNombre,
      })),
    });
  }

  return [...next].sort((a, b) => b.ymd.localeCompare(a.ymd));
}

export function nombreArtesanoClave(nombre?: string | null): string {
  const limpio = (nombre ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return limpio || "artesano del turno";
}

/** Umbral de la meta; si el id viejo no se reconoce, usa el valor del bono. */
export function rangoMetaBono(metaId: string, bonoCOP: number): number {
  const umbral = metaPorId(metaId)?.umbralCOP ?? 0;
  return umbral > 0 ? umbral : Math.max(0, bonoCOP);
}

/**
 * Un bono por artesano y por día: el de la meta más alta.
 * Ámbar no se suma con plata ni bronce del mismo día. Otro artesano, u otro día, se conserva.
 */
export function bonosSoloMetaMasAltaPorArtesanoDia<
  T extends {
    ymd: string;
    metaId: string;
    bonoCOP: number;
    artesanoNombre?: string | null;
    registradoAtMs?: number;
  },
>(items: T[]): T[] {
  const mejor = new Map<string, T>();
  for (const it of items) {
    if (!it?.ymd || !it.metaId) continue;
    const clave = `${it.ymd.trim()}|${nombreArtesanoClave(it.artesanoNombre)}`;
    const prev = mejor.get(clave);
    if (!prev) {
      mejor.set(clave, it);
      continue;
    }
    const rango = rangoMetaBono(it.metaId, it.bonoCOP);
    const rangoPrev = rangoMetaBono(prev.metaId, prev.bonoCOP);
    if (rango > rangoPrev || (rango === rangoPrev && (it.registradoAtMs ?? 0) >= (prev.registradoAtMs ?? 0))) {
      mejor.set(clave, it);
    }
  }
  return Array.from(mejor.values());
}

function compactarHistorialMetaMasAlta(items: HistorialBonoArtesanos[]): HistorialBonoArtesanos[] {
  return bonosSoloMetaMasAltaPorArtesanoDia(items);
}

function quitarHistorialInferiorDelDia(
  puntoVenta: string,
  ymd: string,
  umbralGanador: number,
  artesanoNombre?: string
): void {
  const clave = nombreArtesanoClave(artesanoNombre);
  const items = leerHistorialCrudo(puntoVenta);
  const next = items.filter((it) => {
    if (it.ymd !== ymd || nombreArtesanoClave(it.artesanoNombre) !== clave) return true;
    return rangoMetaBono(it.metaId, it.bonoCOP) >= umbralGanador;
  });
  if (next.length !== items.length) guardarHistorialCrudo(puntoVenta, next);
}

function compactarItemsBilletera(items: BilleteraItemArtesanos[]): BilleteraItemArtesanos[] {
  return bonosSoloMetaMasAltaPorArtesanoDia(items);
}

function upsertHistorialBono(
  puntoVenta: string,
  meta: PlanBonosMeta,
  ymd: string,
  artesanoNombre?: string
): void {
  const pv = puntoVenta.trim();
  const y = ymd.trim();
  if (!planBonosYaIniciado(y)) return;
  const qId = idQuincenaColombia(y);
  if (!pv || qId === "invalid") return;
  const nombre = artesanoNombre?.trim() || "Artesano del turno";
  const key = `${y}:${meta.id}:${nombreArtesanoClave(nombre)}`;
  const id = `${pv.toLowerCase().replace(/\s+/g, "_").slice(0, 40)}_${key}`.replace(/\s+/g, "_");
  const items = leerHistorialCrudo(pv);
  if (
    items.some(
      (it) =>
        it.id === id ||
        it.key === key ||
        (it.ymd === y &&
          it.metaId === meta.id &&
          nombreArtesanoClave(it.artesanoNombre) === nombreArtesanoClave(nombre))
    )
  ) {
    return;
  }
  items.push({
    id,
    key,
    metaId: meta.id,
    ymd: y,
    quincenaId: qId,
    bonoCOP: meta.bonoCOP,
    etiqueta: meta.etiqueta,
    tono: meta.tono,
    artesanoNombre: nombre,
    cancelado: false,
    registradoAtMs: Date.now(),
  });
  guardarHistorialCrudo(pv, items);
}

function leerBilleteraCruda(puntoVenta: string): { quincenaId: string; items: BilleteraItemArtesanos[] } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKeyBilletera(puntoVenta));
    if (!raw) return null;
    const data = JSON.parse(raw) as { quincenaId?: string; items?: BilleteraItemArtesanos[] };
    if (typeof data.quincenaId !== "string" || !Array.isArray(data.items)) return null;
    return { quincenaId: data.quincenaId, items: data.items };
  } catch {
    return null;
  }
}

function guardarBilleteraCruda(
  puntoVenta: string,
  estado: { quincenaId: string; items: BilleteraItemArtesanos[] }
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKeyBilletera(puntoVenta), JSON.stringify(estado));
    emitirBilleteraChanged(puntoVenta);
  } catch {
    /* ignore */
  }
}

/** Lee la billetera de la quincena actual; si cambió la quincena, queda en cero. */
export function leerBilleteraArtesanos(puntoVenta: string, ymd: string): BilleteraArtesanosEstado {
  const pv = puntoVenta.trim();
  const ymdRef = ymd.trim();
  const qId = ymdRef ? idQuincenaColombia(ymdRef) : "invalid";
  if (!pv || qId === "invalid") {
    return { quincenaId: qId, items: [], totalCOP: 0 };
  }
  const cruda = leerBilleteraCruda(pv);
  if (!cruda || cruda.quincenaId !== qId) {
    if (cruda && cruda.quincenaId !== qId) {
      guardarBilleteraCruda(pv, { quincenaId: qId, items: [] });
    }
    return { quincenaId: qId, items: [], totalCOP: 0 };
  }
  const cancelados = new Set(
    leerHistorialCrudo(pv)
      .filter((h) => h.cancelado)
      .map((h) => h.key)
  );
  const filtrados = cruda.items.filter(
    (it) =>
      it &&
      typeof it.bonoCOP === "number" &&
      !cancelados.has(it.key) &&
      planBonosYaIniciado(it.ymd)
  );
  const items = compactarItemsBilletera(filtrados);
  if (
    items.length !== filtrados.length ||
    items.some((it) => !filtrados.some((f) => f.key === it.key))
  ) {
    guardarBilleteraCruda(pv, { quincenaId: qId, items });
  }
  const totalCOP = items.reduce((s, it) => s + Math.max(0, it.bonoCOP), 0);
  return { quincenaId: qId, items, totalCOP };
}

/**
 * Deja en la billetera solo la meta más alta del día.
 * Si ese día ya hay una meta superior, no suma las anteriores.
 * Solo registra desde PLAN_BONOS_INICIO_YMD. Al pasar de quincena, la billetera se reinicia.
 */
export function registrarBonoEnBilletera(
  puntoVenta: string,
  meta: PlanBonosMeta,
  ymd: string,
  artesanoNombre?: string
): BilleteraArtesanosEstado {
  const pv = puntoVenta.trim();
  const y = ymd.trim();
  const qId = idQuincenaColombia(y);
  if (!pv || qId === "invalid") {
    return { quincenaId: qId, items: [], totalCOP: 0 };
  }
  if (!planBonosYaIniciado(y)) {
    return leerBilleteraArtesanos(pv, y);
  }
  const umbral = meta.umbralCOP;
  const claveArtesano = nombreArtesanoClave(artesanoNombre);
  const historial = leerHistorialCrudo(pv);
  const actual = leerBilleteraArtesanos(pv, y);
  const mismoDia = (ymdItem: string, artesanoItem?: string | null) =>
    ymdItem === y && nombreArtesanoClave(artesanoItem) === claveArtesano;
  const hayMetaSuperior =
    historial.some(
      (it) => mismoDia(it.ymd, it.artesanoNombre) && rangoMetaBono(it.metaId, it.bonoCOP) > umbral
    ) ||
    actual.items.some(
      (it) => mismoDia(it.ymd, it.artesanoNombre) && rangoMetaBono(it.metaId, it.bonoCOP) > umbral
    );
  if (hayMetaSuperior) return actual;

  quitarHistorialInferiorDelDia(pv, y, umbral, artesanoNombre);
  upsertHistorialBono(pv, meta, y, artesanoNombre);
  const key = `${y}:${meta.id}:${claveArtesano}`;
  const esEsteBono = (it: { key: string; ymd: string; metaId: string; artesanoNombre?: string | null }) =>
    it.key === key ||
    (it.ymd === y && it.metaId === meta.id && nombreArtesanoClave(it.artesanoNombre) === claveArtesano);
  const sinInferiores = actual.items.filter((it) => {
    if (!mismoDia(it.ymd, it.artesanoNombre)) return true;
    return rangoMetaBono(it.metaId, it.bonoCOP) >= umbral;
  });
  if (sinInferiores.some(esEsteBono)) {
    if (sinInferiores.length !== actual.items.length) {
      guardarBilleteraCruda(pv, { quincenaId: qId, items: sinInferiores });
    }
    const totalCOP = sinInferiores.reduce((s, it) => s + it.bonoCOP, 0);
    return { quincenaId: qId, items: sinInferiores, totalCOP };
  }
  // Si ya estaba cancelado en historial, no vuelve a la billetera.
  const hist = leerHistorialCrudo(pv).find(esEsteBono);
  if (hist?.cancelado) {
    return { ...actual, items: sinInferiores, totalCOP: sinInferiores.reduce((s, it) => s + it.bonoCOP, 0) };
  }
  const items: BilleteraItemArtesanos[] = [
    ...sinInferiores,
    {
      key,
      metaId: meta.id,
      ymd: y,
      bonoCOP: meta.bonoCOP,
      etiqueta: meta.etiqueta,
      tono: meta.tono,
      artesanoNombre: artesanoNombre?.trim() || undefined,
    },
  ];
  guardarBilleteraCruda(pv, { quincenaId: qId, items });
  const totalCOP = items.reduce((s, it) => s + it.bonoCOP, 0);
  return { quincenaId: qId, items, totalCOP };
}

export function pctBarraPlanBonos(ventaCOP: number, maxCOP = PLAN_BONOS_ESCALA_MAX_COP): number {
  if (!Number.isFinite(ventaCOP) || ventaCOP <= 0 || maxCOP <= 0) return 0;
  return Math.min(100, Math.round((ventaCOP / maxCOP) * 1000) / 10);
}

/** Solo la meta más alta cumplida. Bronce, plata y ámbar no se acumulan encima de una superior. */
export function metaMasAltaAlcanzada(ventaCOP: number): PlanBonosMeta | null {
  const v = Number.isFinite(ventaCOP) ? ventaCOP : 0;
  let mejor: PlanBonosMeta | null = null;
  for (const m of PLAN_BONOS_ARTESANOS_METAS) {
    if (v >= m.umbralCOP && (!mejor || m.umbralCOP > mejor.umbralCOP)) mejor = m;
  }
  return mejor;
}

export function metasAlcanzadas(ventaCOP: number): PlanBonosMeta[] {
  const alta = metaMasAltaAlcanzada(ventaCOP);
  return alta ? [alta] : [];
}

/** Un aviso por punto: el del umbral más alto del día. */
export function logrosSoloMetaMasAltaPorPunto(
  logros: PlanBonosLogroPublicado[]
): PlanBonosLogroPublicado[] {
  const mejor = new Map<string, PlanBonosLogroPublicado>();
  for (const logro of logros) {
    const clave = logro.puntoVenta.trim().toLowerCase().replace(/\s+/g, " ");
    const prev = mejor.get(clave);
    if (
      !prev ||
      logro.umbralCOP > prev.umbralCOP ||
      (logro.umbralCOP === prev.umbralCOP && logro.createdAtMs >= prev.createdAtMs)
    ) {
      mejor.set(clave, logro);
    }
  }
  return Array.from(mejor.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function storageKeyLogroLocal(puntoVenta: string, ymd: string, metaId: PlanBonosMetaId): string {
  const pv = puntoVenta.trim().toLowerCase() || "sin-pv";
  return `${STORAGE_PREFIX}:local:${pv}:${ymd}:${metaId}`;
}

export function yaCelebradoLocal(key: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function marcarCelebradoLocal(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
}

export function storageKeyLogroRemotoVisto(logroId: string): string {
  return `${STORAGE_PREFIX}:remoto:${logroId}`;
}

export function yaVistoRemoto(logroId: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(storageKeyLogroRemotoVisto(logroId)) === "1";
  } catch {
    return false;
  }
}

export function marcarVistoRemoto(logroId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(storageKeyLogroRemotoVisto(logroId), "1");
  } catch {
    /* ignore */
  }
}

export function docIdPlanBonosLogro(puntoVenta: string, ymd: string, metaId: PlanBonosMetaId): string {
  const pv = puntoVenta
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gi, "_")
    .slice(0, 80);
  return `${pv}_${ymd}_${metaId}`;
}

export function siguienteMetaPendiente(ventaCOP: number): PlanBonosMeta | null {
  const v = Number.isFinite(ventaCOP) ? ventaCOP : 0;
  return PLAN_BONOS_ARTESANOS_METAS.find((m) => v < m.umbralCOP) ?? null;
}
