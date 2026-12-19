import { describe, expect, it } from "vitest";
import { datosTirillaDesdeFichaFranquiciado } from "./franquiciado-pos";
import { construirTextoTicketPlano } from "./pos-geb-print";
import { payloadTicketDesdeVenta } from "./pos-ticket-desde-venta";
import type { VentaGuardadaLocal } from "./pos-ventas-local-storage";

describe("datos del franquiciado en la tirilla", () => {
  it("lee nombre y NIT de la ficha", () => {
    expect(
      datosTirillaDesdeFichaFranquiciado({
        "NOMBRE FRANQUICIADO": "Ana Pérez",
        NIT: "900123456-1",
      })
    ).toEqual({ nombre: "Ana Pérez", documento: "900123456-1" });
  });

  it("imprime franquiciado, documento y documento equivalente", () => {
    const texto = construirTextoTicketPlano(
      {
        titulo: "DOCUMENTO EQUIVALENTE",
        puntoVenta: "Punto Demo",
        precuentaNombre: "Cuenta",
        fechaHora: "19/12/2026",
        clienteNombre: "Consumidor final",
        franquiciadoNombre: "Ana Pérez",
        franquiciadoDocumento: "900123456-1",
        tipoComprobanteLabel: "Documento equivalente",
        vendedorLabel: "Cajero",
        lineas: [],
        total: 9000,
      },
      42
    );
    expect(texto).toContain("DOCUMENTO EQUIVALENTE");
    expect(texto).toContain("Franquiciado: Ana Perez");
    expect(texto).toContain("Documento: 900123456-1");
    expect(texto).toContain("Comprobante: Documento equivalente");
  });

  it("la reimpresión marca documento equivalente", () => {
    const venta = {
      id: "v1",
      isoTimestamp: "2026-12-19T17:00:00.000Z",
      puntoVenta: "Punto Demo",
      total: 9000,
      lineas: [],
      tipoComprobanteAlCobro: "documento_interno",
    } as unknown as VentaGuardadaLocal;
    const ticket = payloadTicketDesdeVenta(venta);
    expect(ticket.titulo).toBe("DOCUMENTO EQUIVALENTE");
    expect(ticket.tipoComprobanteLabel).toBe("Documento equivalente");
  });
});
