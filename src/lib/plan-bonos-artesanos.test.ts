import { describe, expect, it } from "vitest";
import {
  bonosSoloMetaMasAltaPorArtesanoDia,
  docIdPlanBonosLogro,
  esEmojiFelicitarPlanBonos,
  idQuincenaColombia,
  logrosSoloMetaMasAltaPorPunto,
  metasAlcanzadas,
  pctBarraPlanBonos,
  planBonosYaIniciado,
  rangoEtiquetaQuincena,
  siguienteMetaPendiente,
  totalReaccionesPlanBonos,
} from "@/lib/plan-bonos-artesanos";

describe("plan-bonos-artesanos", () => {
  it("calcula porcentaje acotado a 100", () => {
    expect(pctBarraPlanBonos(0)).toBe(0);
    expect(pctBarraPlanBonos(500_000)).toBe(50);
    expect(pctBarraPlanBonos(1_000_000)).toBe(100);
    expect(pctBarraPlanBonos(1_200_000)).toBe(100);
  });

  it("reconoce solo la meta más alta cumplida", () => {
    expect(metasAlcanzadas(499_999)).toHaveLength(0);
    expect(metasAlcanzadas(500_000).map((m) => m.id)).toEqual(["bronce_500"]);
    expect(metasAlcanzadas(700_000).map((m) => m.id)).toEqual(["plata_700"]);
    expect(metasAlcanzadas(800_000).map((m) => m.id)).toEqual(["ambar_800"]);
    expect(metasAlcanzadas(1_000_000).map((m) => m.id)).toEqual(["oro_1000"]);
    expect(metasAlcanzadas(1_500_000).map((m) => m.id)).toEqual(["oro_1000"]);
  });

  it("avisa una sola meta por punto: la de mayor umbral", () => {
    const base = {
      umbralCOP: 500_000,
      bonoCOP: 10_000,
      etiqueta: "Meta bronce",
      tono: "bronce" as const,
      puntoVenta: "Chapinero",
      ventaAlcanzada: 900_000,
      ymd: "2026-12-02",
      createdAtMs: 1,
    };
    const visibles = logrosSoloMetaMasAltaPorPunto([
      { ...base, id: "a", metaId: "bronce_500" },
      {
        ...base,
        id: "b",
        metaId: "ambar_800",
        umbralCOP: 800_000,
        bonoCOP: 30_000,
        etiqueta: "Meta ámbar",
        tono: "ambar",
        createdAtMs: 2,
      },
      {
        ...base,
        id: "c",
        metaId: "oro_1000",
        umbralCOP: 1_000_000,
        bonoCOP: 100_000,
        etiqueta: "Bono de oro",
        tono: "oro",
        puntoVenta: "Usaquén",
        createdAtMs: 3,
      },
    ]);
    expect(visibles.map((l) => l.id)).toEqual(["c", "b"]);
  });

  it("no suma plata ni bronce el mismo día en que ya hay ámbar u oro", () => {
    const lista = bonosSoloMetaMasAltaPorArtesanoDia([
      { ymd: "2026-11-27", metaId: "ambar_800", bonoCOP: 30_000, artesanoNombre: "Anabel Ruiz Lugo" },
      { ymd: "2026-11-27", metaId: "plata_700", bonoCOP: 20_000, artesanoNombre: "Anabel Ruiz Lugo" },
      { ymd: "2026-11-27", metaId: "bronce_500", bonoCOP: 10_000, artesanoNombre: "Anabel Ruiz Lugo" },
      { ymd: "2026-11-20", metaId: "bronce_500", bonoCOP: 10_000, artesanoNombre: "Anabel Ruiz Lugo" },
      { ymd: "2026-11-06", metaId: "bronce_500", bonoCOP: 10_000, artesanoNombre: "Anabel Ruiz Lugo" },
      { ymd: "2026-10-29", metaId: "bronce_500", bonoCOP: 10_000, artesanoNombre: "Anabel Ruiz Lugo", registradoAtMs: 1 },
      { ymd: "2026-10-29", metaId: "bronce_500", bonoCOP: 10_000, artesanoNombre: "Anabel Ruiz Lugo", registradoAtMs: 2 },
      { ymd: "2026-11-29", metaId: "oro_1000", bonoCOP: 100_000, artesanoNombre: "Daniela Jordan Hurtado" },
      { ymd: "2026-11-29", metaId: "ambar_800", bonoCOP: 30_000, artesanoNombre: "Daniela Jordan Hurtado" },
      { ymd: "2026-11-27", metaId: "bronce_500", bonoCOP: 10_000, artesanoNombre: "Otra Artesana" },
    ]);

    const anabel = lista.filter((b) => b.artesanoNombre === "Anabel Ruiz Lugo");
    expect(anabel.filter((b) => b.ymd === "2026-11-27").map((b) => b.metaId)).toEqual(["ambar_800"]);
    expect(anabel.filter((b) => b.ymd === "2026-10-29")).toHaveLength(1);
    expect(anabel.reduce((s, b) => s + b.bonoCOP, 0)).toBe(60_000);
    expect(lista.filter((b) => b.artesanoNombre === "Daniela Jordan Hurtado").map((b) => b.metaId)).toEqual([
      "oro_1000",
    ]);
    expect(lista.some((b) => b.artesanoNombre === "Otra Artesana" && b.ymd === "2026-11-27")).toBe(true);
  });

  it("indica la siguiente meta pendiente", () => {
    expect(siguienteMetaPendiente(0)?.id).toBe("bronce_500");
    expect(siguienteMetaPendiente(500_000)?.id).toBe("plata_700");
    expect(siguienteMetaPendiente(700_000)?.id).toBe("ambar_800");
    expect(siguienteMetaPendiente(800_000)?.id).toBe("oro_1000");
    expect(siguienteMetaPendiente(1_000_000)).toBeNull();
  });

  it("arma docId estable", () => {
    expect(docIdPlanBonosLogro("Punto Demo App", "2026-10-18", "bronce_500")).toBe(
      "punto_demo_app_2026-10-18_bronce_500"
    );
  });

  it("parte quincenas 1–15 y 16–fin", () => {
    expect(idQuincenaColombia("2026-10-15")).toBe("2026-10-Q1");
    expect(idQuincenaColombia("2026-10-16")).toBe("2026-10-Q2");
    expect(rangoEtiquetaQuincena("2026-10-18").desde).toBe("2026-10-16");
    expect(rangoEtiquetaQuincena("2026-10-18").hasta).toBe("2026-10-31");
  });

  it("valida emojis de felicitación", () => {
    expect(esEmojiFelicitarPlanBonos("🔥")).toBe(true);
    expect(esEmojiFelicitarPlanBonos("pizza")).toBe(false);
    expect(totalReaccionesPlanBonos({ "👏": ["a", "b"], "🔥": ["c"] })).toBe(3);
  });

  it("billetera solo desde el 23 de octubre 2026", () => {
    expect(planBonosYaIniciado("2026-10-22")).toBe(false);
    expect(planBonosYaIniciado("2026-10-23")).toBe(true);
    expect(planBonosYaIniciado("2026-10-24")).toBe(true);
  });
});
