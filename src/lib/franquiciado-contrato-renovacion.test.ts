import { describe, expect, it } from "vitest";
import { ymdColombia } from "./fecha-colombia";
import { finDiaColombiaMs } from "./fecha-colombia";
import {
  INICIO_GRACIA_UNICA_CONTRATOS_VENCIDOS_MS,
  debeMostrarAvisoContratoVencido,
  fechaContratoAYmd,
  fechaVencimientoContratoDesdeFicha,
  mensajeRenovacionPos,
  plazoSuspensionContratoVencido,
  textoContadorSuspensionContrato,
} from "./franquiciado-pos";

describe("vencimiento del contrato del franquiciado", () => {
  it("lee la fecha de la ficha en formato colombiano", () => {
    expect(
      fechaVencimientoContratoDesdeFicha({
        "FECHA VENCIMIENTO CONTRATO": "31/12/2026",
      })
    ).toBe("2026-12-31");
  });

  it("conserva una fecha ISO de calendario sin correr el día", () => {
    expect(fechaContratoAYmd("2026-12-31")).toBe("2026-12-31");
  });

  it("arma el mensaje de renovación con la fecha del contrato", () => {
    const hoy = ymdColombia();
    const mensaje = mensajeRenovacionPos(hoy);
    expect(mensaje).toContain("Renovación del POS");
    expect(mensaje).toContain("vence hoy");
  });

  it("esta vez cuenta 48 horas desde ahora si el contrato ya estaba vencido", () => {
    const plazo = plazoSuspensionContratoVencido(
      "2026-11-26",
      INICIO_GRACIA_UNICA_CONTRATOS_VENCIDOS_MS + 2 * 3_600_000
    );
    expect(plazo?.vencido).toBe(true);
    expect(plazo?.horas).toBe(46);
    expect(textoContadorSuspensionContrato(plazo!)).toContain("46 horas");
  });

  it("da 48 horas desde el fin del día si el contrato vence después de la gracia única", () => {
    const fin = finDiaColombiaMs("2026-12-23");
    const plazo = plazoSuspensionContratoVencido("2026-12-23", fin + 2 * 3_600_000);
    expect(plazo?.vencido).toBe(true);
    expect(plazo?.horas).toBe(46);
  });

  it("deja el contador en cero cuando ya pasaron las 48 horas de la gracia única", () => {
    const plazo = plazoSuspensionContratoVencido(
      "2026-11-26",
      INICIO_GRACIA_UNICA_CONTRATOS_VENCIDOS_MS + 49 * 3_600_000
    );
    expect(plazo?.restanteMs).toBe(0);
    expect(textoContadorSuspensionContrato(plazo!)).toContain("ya terminó");
  });

  it("vuelve a mostrar el aviso después de una hora de trabajo", () => {
    const ahora = 10_000_000;
    expect(debeMostrarAvisoContratoVencido(null, ahora)).toBe(true);
    expect(debeMostrarAvisoContratoVencido(ahora - 30 * 60_000, ahora)).toBe(false);
    expect(debeMostrarAvisoContratoVencido(ahora - 60 * 60_000, ahora)).toBe(true);
  });
});
