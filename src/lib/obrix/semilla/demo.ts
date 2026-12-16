import { marcaPorId, validarAtributos } from '../dominio/catalogo';
import { leerAtributos, nombreSugerido } from '../dominio/emparejamiento';
import { normalizarTexto } from '../dominio/normalizar';
import { completarConTipo, sincronizarMarcas, tipoPorId } from '../dominio/tipificar';
import type { Datos, Local, Oferta, Producto } from '../dominio/tipos';
import { precioPorUnidadBase } from '../dominio/unidades';
import { motor, tamanioEnBase, UNIDAD_CATALOGO } from '../motor';

// Los 8 locales de prueba de la Consola, cargados como si hubieran subido su lista:
// cada línea pasa por el normalizador del motor. Lo que reconoce con confianza alta se da por
// revisado (como hacía la Consola original); lo demás queda en la cola de revisión.
// Precios y stock son inventados por el motor (DEMO), igual que en la Consola original.

/** Firma de un producto para no duplicarlo: tipo, marca, tamaño y características leídas del nombre. */
function firma(tipoId: string, marca: string, tam: number, nombre: string): string {
  const leido = motor().productosV2.leer(nombre, tipoId) as {
    grupos: Record<string, Set<string>>;
    propiedades: Set<string>;
    medidas: Record<string, { valor: number }>;
  };
  const grupos = Object.entries(leido.grupos)
    .map(([g, v]) => `${g}:${[...v].sort().join('+')}`)
    .sort()
    .join(',');
  const medidas = Object.entries(leido.medidas)
    .map(([c, m]) => `${c}:${m.valor}`)
    .sort()
    .join(',');
  return [tipoId, normalizarTexto(marca), Math.round(tam * 1000) / 1000, grupos, [...leido.propiedades].sort().join(','), medidas].join('#');
}

const CODIGO = /^(\d{3,})\s+/;

export function agregarLocalesDemo(datos: Datos, fecha: string): void {
  const O = motor();
  sincronizarMarcas(datos);
  let idLocal = Math.max(0, ...datos.locales.map((l) => l.id));
  let idProducto = Math.max(0, ...datos.productos.map((p) => p.id));
  let idOferta = Math.max(0, ...datos.ofertas.map((o) => o.id));
  let idMarca = Math.max(0, ...datos.marcas.map((m) => m.id));

  const porFirma = new Map<string, Producto>();
  for (const p of datos.productos) {
    if (!p.tipoId || p.estado !== 'aprobado') continue;
    const tam = tamanioEnBase(p.tipoId, p.contenido, p.unidadCodigo);
    if (tam) porFirma.set(firma(p.tipoId, marcaPorId(datos, p.marcaId)?.nombre ?? '', tam, p.nombre), p);
  }
  const marcaId = (nombre: string | null): number | null => {
    if (!nombre) return null;
    const n = normalizarTexto(nombre);
    const m = datos.marcas.find((x) => normalizarTexto(x.nombre) === n || x.alias.some((a) => normalizarTexto(a) === n));
    if (m) return m.id;
    datos.marcas.push({ id: ++idMarca, nombre, alias: [] });
    return idMarca;
  };

  for (const def of O.datos.locales.definiciones()) {
    const prefijo = def.nombre.split(' ').slice(-1)[0].slice(0, 3).toUpperCase();
    const local: Local = {
      id: ++idLocal,
      nombre: def.nombre,
      direccion: def.direccion,
      localidad: '',
      telefono: '',
      mapeoExcel: null,
      lat: def.ubicacion.lat,
      lng: def.ubicacion.lng,
    };
    datos.locales.push(local);
    const codigos = new Set<string>();
    def.lineas.forEach((linea, i) => {
      const r = O.normalizar.normalizarProducto(linea);
      const tipoPrecio = r.tipoId ?? r.sugerido ?? r.candidatos?.[0]?.tipoId ?? null;
      if (!r.presentacion || !tipoPrecio) return; // sin tipo ni presentación no hay de dónde sacar un precio de prueba
      let cantidad = r.presentacion.cantidad;
      let unidadCodigo = UNIDAD_CATALOGO[r.presentacion.unidad];
      if (r.presentacion.unidad === 't') {
        cantidad *= 1000;
        unidadCodigo = 'KGM';
      }
      if (!unidadCodigo || !(cantidad > 0)) return;
      const precio = O.datos.locales.precioDemo(def, linea, { ...r, tipoId: tipoPrecio });
      if (!(precio > 0)) return;
      const codigoLeido = linea.match(CODIGO)?.[1];
      let codigoLocal = codigoLeido ?? `${prefijo}-${String(i + 1).padStart(4, '0')}`;
      if (codigos.has(codigoLocal)) codigoLocal = `${codigoLocal}-${i + 1}`;
      codigos.add(codigoLocal);

      const oferta: Oferta = {
        id: ++idOferta,
        localId: local.id,
        productoId: null,
        codigoLocal,
        nombreOriginal: O.datos.locales.sinCodigo(linea),
        marcaTexto: r.marca ?? null,
        gtin: null,
        presentacion: null,
        descripcion: null,
        categoriaTexto: null,
        precio,
        precioAnterior: null,
        cantidad,
        unidadCodigo,
        precioUnidadBase: precioPorUnidadBase(precio, cantidad, unidadCodigo),
        stock: O.datos.locales.stockDemo(def.id, linea),
        estadoEmparejamiento: 'propuesto',
        enUltimaLista: true,
        importacionId: null,
        actualizadoAt: fecha,
        createdAt: fecha,
      };
      datos.ofertas.push(oferta);

      const tipo = r.confianza === 'alta' ? tipoPorId(datos, r.tipoId) : null;
      const tam = tipo ? tamanioEnBase(tipo.id, cantidad, unidadCodigo) : null;
      if (!tipo || !tipo.activo || !tipo.categoriaId || !tam) return; // queda en la cola de revisión

      const clave = firma(tipo.id, r.marca ?? '', tam, oferta.nombreOriginal);
      let producto = porFirma.get(clave);
      if (!producto) {
        const atributos = completarConTipo(datos, tipo.id, leerAtributos(datos, tipo.categoriaId, oferta.nombreOriginal));
        // Un valor mal leído manda la línea a la cola. Si falta un atributo obligatorio, el producto
        // entra igual y queda marcado como incompleto.
        if (validarAtributos(datos, tipo.categoriaId, atributos).length) return;
        producto = {
          id: ++idProducto,
          nombre: nombreSugerido(datos, oferta),
          marcaId: marcaId(r.marca),
          categoriaId: tipo.categoriaId,
          modelo: null,
          gtin: null,
          tipoId: tipo.id,
          atributos,
          contenido: cantidad,
          unidadCodigo,
          estado: 'aprobado',
          textosAlternativos: [],
          creadoPorLocalId: local.id,
          createdAt: fecha,
          revisadoAt: fecha,
        };
        datos.productos.push(producto);
        porFirma.set(clave, producto);
      } else if (normalizarTexto(producto.nombre) !== normalizarTexto(oferta.nombreOriginal)) {
        if (!producto.textosAlternativos.some((t) => normalizarTexto(t) === normalizarTexto(oferta.nombreOriginal)))
          producto.textosAlternativos.push(oferta.nombreOriginal);
      }
      oferta.productoId = producto.id;
      oferta.estadoEmparejamiento = 'revisado';
    });
  }
}
