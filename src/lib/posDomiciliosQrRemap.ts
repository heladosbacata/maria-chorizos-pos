function clavePuntoQr(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.\u00b7]/g, "")
    .replace(/\s+/g, " ");
}

export function slugDomiciliosQr(texto: string): string {
  return texto
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const REMAP_QR_DOMICILIOS: Array<{
  destino: string;
  slugs: string[];
  claves: string[];
  debeIncluir?: string[];
}> = [
  {
    destino: "Llano Grande",
    slugs: ["orito-putumayo", "orito"],
    claves: ["orito putumayo", "orito"],
    debeIncluir: ["orito", "putumayo"],
  },
  {
    destino: "Homecenter Yopal",
    slugs: ["unicentro-yopal", "cc-unicentro-yopal", "c-c-unicentro-yopal"],
    claves: ["unicentro yopal", "cc unicentro yopal", "c c unicentro yopal"],
    debeIncluir: ["unicentro", "yopal"],
  },
];

export function remapPuntoVentaQrDomicilios(puntoVenta: string, slug?: string): string {
  const pv = puntoVenta.trim();
  const slugNorm = slugDomiciliosQr(slug || "");
  const clavePv = clavePuntoQr(pv);

  for (const regla of REMAP_QR_DOMICILIOS) {
    const porSlug = Boolean(slugNorm && regla.slugs.includes(slugNorm));
    const porNombre = Boolean(clavePv && regla.claves.some((c) => clavePv === clavePuntoQr(c)));
    const porPartes = Boolean(
      clavePv && regla.debeIncluir && regla.debeIncluir.every((parte) => clavePv.includes(parte))
    );
    if (porSlug || porNombre || porPartes) return regla.destino;
  }
  return pv;
}
