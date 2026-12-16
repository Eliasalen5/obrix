import type ExcelJS from 'exceljs';
import { CAMPOS, type FilaValidada } from '../dominio/importacion';

export interface ArchivoLeido {
  encabezados: string[];
  filas: Record<string, string>[];
}

export const MAXIMO_FILAS = 5000;

// Las librerías de Excel y CSV pesan mucho: se cargan recién cuando hacen falta
async function excel() {
  return (await import('exceljs')).default;
}
async function csv() {
  return (await import('papaparse')).default;
}

function textoCelda(celda: ExcelJS.Cell): string {
  const v = celda.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object' && 'result' in v) return v.result === undefined || v.result === null ? '' : String(v.result);
  return celda.text.trim();
}

/** Lee la primera hoja de un .xlsx o un .csv. La primera fila son los encabezados. */
export async function leerArchivo(archivo: File): Promise<ArchivoLeido> {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith('.csv') || nombre.endsWith('.txt')) {
    const texto = await archivo.text();
    const Papa = await csv();
    const r = Papa.parse<Record<string, string>>(texto, { header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim() });
    const encabezados = (r.meta.fields ?? []).filter(Boolean);
    return { encabezados, filas: r.data.map((f) => Object.fromEntries(encabezados.map((e) => [e, String(f[e] ?? '').trim()]))) };
  }
  if (!nombre.endsWith('.xlsx')) throw new Error('El archivo tiene que ser .xlsx o .csv. Si es .xls viejo, guardalo como .xlsx desde Excel.');
  const libro = new (await excel()).Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  const hoja = libro.worksheets[0];
  if (!hoja) throw new Error('El archivo no tiene hojas.');
  const encabezados: string[] = [];
  const columnas: number[] = [];
  hoja.getRow(1).eachCell({ includeEmpty: false }, (celda, col) => {
    const t = textoCelda(celda);
    if (t) {
      encabezados.push(t);
      columnas.push(col);
    }
  });
  if (!encabezados.length) throw new Error('La primera fila tiene que tener los nombres de las columnas.');
  const filas: Record<string, string>[] = [];
  for (let n = 2; n <= hoja.rowCount; n++) {
    const fila = hoja.getRow(n);
    const datos = Object.fromEntries(encabezados.map((e, i) => [e, textoCelda(fila.getCell(columnas[i]))]));
    if (Object.values(datos).some((v) => v !== '')) filas.push(datos);
  }
  return { encabezados, filas };
}

function descargar(buffer: ArrayBuffer, nombre: string) {
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function estiloEncabezado(fila: ExcelJS.Row) {
  fila.font = { bold: true };
  fila.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6EEF8' } };
}

/** Arma la plantilla Obrix: una hoja para cargar y otra con las instrucciones. */
export async function generarPlantilla(): Promise<ArrayBuffer> {
  const libro = new (await excel()).Workbook();
  const hoja = libro.addWorksheet('Productos');
  hoja.columns = CAMPOS.map((c) => ({ header: c.campo, key: c.campo, width: Math.max(14, c.ejemplo.length + 4) }));
  estiloEncabezado(hoja.getRow(1));
  hoja.addRow(Object.fromEntries(CAMPOS.map((c) => [c.campo, c.ejemplo])));
  hoja.views = [{ state: 'frozen', ySplit: 1 }];

  const ayuda = libro.addWorksheet('Instrucciones');
  ayuda.columns = [
    { header: 'Columna', key: 'campo', width: 16 },
    { header: 'Qué es', key: 'etiqueta', width: 26 },
    { header: 'Obligatoria', key: 'obligatorio', width: 30 },
    { header: 'Formato', key: 'formato', width: 60 },
    { header: 'Ejemplo', key: 'ejemplo', width: 30 },
  ];
  estiloEncabezado(ayuda.getRow(1));
  for (const c of CAMPOS)
    ayuda.addRow({
      ...c,
      obligatorio: c.obligatorio === 'si' ? 'Sí' : c.obligatorio === 'no' ? 'No' : 'Sí, si no se puede leer del nombre',
    });
  ayuda.addRow({});
  ayuda.addRow({ campo: 'Notas', etiqueta: 'Los precios van con IVA incluido. La fila 2 de la hoja Productos es un ejemplo: borrala antes de importar.' });
  ayuda.addRow({ etiqueta: 'Si ya tenés tu propia lista, podés subirla igual: Obrix te pide que indiques qué columna es cada dato.' });
  return libro.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

export async function descargarPlantilla() {
  descargar(await generarPlantilla(), 'plantilla-obrix.xlsx');
}

/** Las filas con error, con sus columnas originales y una columna más que dice qué corregir. */
export async function descargarFilasConError(encabezados: string[], filas: FilaValidada[], nombreArchivo: string) {
  const libro = new (await excel()).Workbook();
  const hoja = libro.addWorksheet('Filas con error');
  hoja.columns = [
    { header: 'Fila original', key: '__fila', width: 12 },
    ...encabezados.map((e) => ({ header: e, key: e, width: Math.min(40, Math.max(12, e.length + 4)) })),
    { header: 'Qué corregir', key: '__errores', width: 60 },
  ];
  estiloEncabezado(hoja.getRow(1));
  for (const f of filas.filter((x) => x.estado === 'error')) {
    hoja.addRow({ __fila: f.numeroFila, ...f.datos, __errores: f.errores.map((e) => e.mensaje).join(' ') });
  }
  const base = nombreArchivo.replace(/\.(xlsx|csv|txt)$/i, '');
  descargar((await libro.xlsx.writeBuffer()) as ArrayBuffer, `${base}-errores.xlsx`);
}
