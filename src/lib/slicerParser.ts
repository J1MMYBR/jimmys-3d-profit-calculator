import JSZip from 'jszip';
import type { ParsedSlicerFilament, SlicerParseResult } from '../types';

export function parseDurationToSeconds(str: string): number {
  if (!str) return 0;
  const clean = str.trim();
  if (/^\d+(\.\d+)?$/.test(clean)) return Math.round(Number(clean));
  // Suporte a horas decimais como "5.9 h" ou "6.5h" (padrão MakerWorld)
  const decHours = clean.match(/^(\d+(?:[.,]\d+)?)\s*h(?:ours?|oras?)?$/i);
  if (decHours) {
    return Math.round(parseFloat(decHours[1].replace(',', '.')) * 3600);
  }
  let secs = 0;
  const d = clean.match(/(\d+)\s*d/i);
  const h = clean.match(/(\d+)\s*h/i);
  const m = clean.match(/(\d+)\s*m(?!s)/i);
  const s = clean.match(/(\d+)\s*s/i);
  if (d) secs += Number(d[1]) * 86400;
  if (h) secs += Number(h[1]) * 3600;
  if (m) secs += Number(m[1]) * 60;
  if (s) secs += Number(s[1]);
  return secs;
}

export function parseGcodeText(text: string): SlicerParseResult {
  // Detectar fatiador
  let slicer = 'Fatiador G-code';
  if (/BambuStudio/i.test(text)) slicer = 'Bambu Studio';
  else if (/OrcaSlicer/i.test(text)) slicer = 'OrcaSlicer';
  else if (/PrusaSlicer/i.test(text)) slicer = 'PrusaSlicer';
  else if (/Cura_SteamEngine|GENERATED WITH CURA/i.test(text)) slicer = 'Cura';

  // Detectar impressora
  let printer = '';
  const printerMatch =
    text.match(/;\s*printer_model\s*=\s*(.+)/i) ||
    text.match(/;\s*printer_settings_id\s*=\s*(.+)/i) ||
    text.match(/;\s*MACHINE\s*:\s*(.+)/i);
  if (printerMatch) printer = printerMatch[1].trim();

  // Metadados técnicos extras
  const layerMatch =
    text.match(/;\s*layer_height\s*=\s*([\d.]+)/i) ||
    text.match(/;\s*Layer height:\s*([\d.]+)/i);
  const layerHeight = layerMatch ? `${layerMatch[1]}mm` : undefined;

  const nozzleMatch = text.match(/;\s*nozzle_diameter\s*=\s*([\d.]+)/i);
  const nozzleDiameter = nozzleMatch ? `${nozzleMatch[1]}mm` : undefined;

  const wallMatch = text.match(/;\s*(?:wall_loops|perimeters)\s*=\s*(\d+)/i);
  const wallLoops = wallMatch ? Number(wallMatch[1]) : undefined;

  const infillMatch = text.match(/;\s*(?:sparse_infill_density|fill_density)\s*=\s*([\d.]+%?)/i);
  const infillDensity = infillMatch
    ? infillMatch[1].endsWith('%')
      ? infillMatch[1]
      : `${infillMatch[1]}%`
    : undefined;

  // Tempo estimado
  let totalSeconds = 0;
  const timePatterns = [
    /;\s*total estimated time:\s*([^\r\n]+)/i,
    /;\s*estimated printing time \(normal mode\)\s*=\s*([^\r\n]+)/i,
    /;\s*model printing time:\s*([^\r\n]+)/i,
    /;\s*TIME\s*:\s*(\d+)/i,
  ];
  for (const pat of timePatterns) {
    const m = text.match(pat);
    if (m) {
      totalSeconds = parseDurationToSeconds(m[1]);
      if (totalSeconds > 0) break;
    }
  }

  // Tipos e cores de filamento
  const typesMatch = text.match(/;\s*filament_type\s*=\s*([^\r\n]+)/i);
  const types = typesMatch
    ? typesMatch[1].split(/[;,]/).map((s) => s.trim()).filter(Boolean)
    : [];

  const colorsMatch = text.match(/;\s*filament_colour\s*=\s*([^\r\n]+)/i);
  const colors = colorsMatch
    ? colorsMatch[1].split(/[;,]/).map((s) => s.trim()).filter(Boolean)
    : [];

  // Pesos por filamento em gramas
  const filaments: ParsedSlicerFilament[] = [];
  let totalGrams = 0;
  const weightsLine =
    text.match(/;\s*filament used \[g\]\s*=\s*([^\r\n]+)/i) ||
    text.match(/;\s*total filament weight \[g\]\s*[:=]\s*([^\r\n]+)/i);

  if (weightsLine) {
    const vals = weightsLine[1]
      .split(/[;,]/)
      .map((v) => parseFloat(v.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);
    vals.forEach((g, idx) => {
      totalGrams += g;
      filaments.push({
        type: types[idx] || types[0] || 'PLA',
        color: colors[idx] || '',
        grams: Number(g.toFixed(1)),
      });
    });
  } else {
    // Fallback Cura: ;Filament used: 12.345m (~2.98g/m para PLA 1.75mm)
    const metersMatch = text.match(/;\s*Filament used:\s*([\d.]+)\s*m/i);
    if (metersMatch) {
      const grams = Number((parseFloat(metersMatch[1]) * 2.98).toFixed(1));
      totalGrams = grams;
      filaments.push({ type: types[0] || 'PLA', color: colors[0] || '', grams });
    }
  }

  // Peso de purga/flush (opcional)
  let purgeGrams = 0;
  const flushMatch = text.match(
    /;\s*total filament used for flush \[g\]\s*[:=]\s*([\d.]+)/i
  );
  if (flushMatch) purgeGrams = Number(parseFloat(flushMatch[1]).toFixed(1));

  return {
    slicer,
    printer,
    totalSeconds,
    totalGrams: Number(totalGrams.toFixed(1)),
    purgeGrams,
    filaments,
    isEstimate: false,
    layerHeight,
    nozzleDiameter,
    wallLoops,
    infillDensity,
  };
}

export function parseSliceInfoXml(xmlText: string): SlicerParseResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');

  let totalSeconds = 0;
  let totalGrams = 0;
  let printer = '';
  const slicer = 'Bambu / OrcaSlicer';

  doc.querySelectorAll('metadata').forEach((meta) => {
    const key = (meta.getAttribute('key') || '').toLowerCase();
    const val = meta.getAttribute('value') || '';
    if (key === 'prediction') totalSeconds += Number(val) || 0;
    if (key === 'weight') totalGrams += parseFloat(val) || 0;
    if (key === 'printer_model_id' && val) printer = val;
  });

  const filaments: ParsedSlicerFilament[] = [];
  doc.querySelectorAll('filament').forEach((el) => {
    const usedG = parseFloat(el.getAttribute('used_g') || '0');
    if (usedG > 0) {
      filaments.push({
        type: el.getAttribute('type') || 'PLA',
        color: el.getAttribute('color') || '',
        grams: Number(usedG.toFixed(1)),
      });
    }
  });

  if (totalGrams <= 0 && filaments.length > 0) {
    totalGrams = filaments.reduce((acc, f) => acc + f.grams, 0);
  }

  return {
    slicer,
    printer,
    totalSeconds: Math.round(totalSeconds),
    totalGrams: Number(totalGrams.toFixed(1)),
    purgeGrams: 0,
    filaments,
    isEstimate: false,
  };
}

export interface ThreeMfExtraMetadata {
  modelTitle?: string;
  designer?: string;
  description?: string;
  printer?: string;
  layerHeight?: string;
  nozzleDiameter?: string;
  wallLoops?: number;
  infillDensity?: string;
  infillPercentNumber?: number;
  plateCount?: number;
  filamentTypes: string[];
  filamentColors: string[];
  thumbnailDataUrl?: string;
}

/**
 * Decodifica entidades HTML (incluindo double-escape usado pelo Bambu Studio/MakerWorld,
 * ex: "&amp;lt;li&amp;gt;") preservando quebras de linha de <br>, </p> e <li>.
 */
function decodeHtmlRichText(raw: string): string {
  const decodeOnce = (s: string) =>
    s
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&nbsp;/g, ' ');

  // Decodifica até 2x para lidar com double-escape (&amp;lt;p&amp;gt;)
  const unescaped = decodeOnce(decodeOnce(raw));
  return unescaped
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/p\s*>/gi, '\n')
    .replace(/<\s*li\b[^>]*>/gi, '\n- ')
    .replace(/<\s*\/li\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extrai metadados de projeto (Título, Autor, Descrição, Perfil) do XML 3D/3dmodel.model.
 */
export function parse3mfModelMetadataXml(
  xmlText: string
): Pick<ThreeMfExtraMetadata, 'modelTitle' | 'designer' | 'description'> & {
  profileTitle?: string;
} {
  const out: Pick<ThreeMfExtraMetadata, 'modelTitle' | 'designer' | 'description'> & {
    profileTitle?: string;
  } = {};
  const metaRegex = /<metadata\b[^>]*name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/metadata>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(xmlText)) !== null) {
    const name = match[1].trim().toLowerCase();
    const rawVal = match[2];
    const value = decodeHtmlRichText(rawVal);
    if (!value) continue;
    if (name === 'title' && !out.modelTitle) out.modelTitle = value;
    if ((name === 'designer' || name === 'author') && !out.designer) out.designer = value;
    if (name === 'description' && !out.description) out.description = value;
    if (name === 'profiletitle' && !out.profileTitle) out.profileTitle = value;
  }
  return out;
}

/**
 * Extrai parâmetros técnicos do Metadata/project_settings.config (JSON usado no Bambu Studio / OrcaSlicer / MakerWorld).
 */
export function parseProjectSettingsJson(
  jsonText: string
): Partial<ThreeMfExtraMetadata> {
  try {
    const data = JSON.parse(jsonText) as Record<string, unknown>;
    const firstStr = (v: unknown): string | undefined => {
      if (Array.isArray(v) && v.length > 0 && v[0] !== undefined) return String(v[0]).trim();
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number') return String(v);
      return undefined;
    };

    const layerRaw = firstStr(data.layer_height);
    const nozzleRaw = firstStr(data.nozzle_diameter);
    const wallsRaw = firstStr(data.wall_loops);
    const infillRaw = firstStr(data.sparse_infill_density);
    const printerRaw =
      firstStr(data.printer_model) || firstStr(data.printer_settings_id);

    const filamentTypes = Array.isArray(data.filament_type)
      ? data.filament_type.map((x) => String(x).trim()).filter(Boolean)
      : [];
    const filamentColors = Array.isArray(data.filament_colour)
      ? data.filament_colour.map((x) => String(x).trim()).filter(Boolean)
      : [];

    const infillNum = infillRaw ? parseFloat(infillRaw.replace('%', '')) : undefined;

    return {
      printer: printerRaw,
      layerHeight: layerRaw ? (layerRaw.endsWith('mm') ? layerRaw : `${layerRaw}mm`) : undefined,
      nozzleDiameter: nozzleRaw
        ? nozzleRaw.endsWith('mm')
          ? nozzleRaw
          : `${nozzleRaw}mm`
        : undefined,
      wallLoops: wallsRaw && !Number.isNaN(Number(wallsRaw)) ? Number(wallsRaw) : undefined,
      infillDensity: infillRaw
        ? infillRaw.endsWith('%')
          ? infillRaw
          : `${infillRaw}%`
        : undefined,
      infillPercentNumber:
        infillNum !== undefined && !Number.isNaN(infillNum) ? infillNum : undefined,
      filamentTypes,
      filamentColors,
    };
  } catch {
    return {};
  }
}

async function extract3mfExtraMetadata(zip: JSZip): Promise<ThreeMfExtraMetadata> {
  const fileNames = Object.keys(zip.files);
  const meta: ThreeMfExtraMetadata = {
    filamentTypes: [],
    filamentColors: [],
  };

  // 1) Metadados do arquivo principal 3D/3dmodel.model (Title, Designer, Description)
  const rootModelKey =
    fileNames.find((n) => /^3d\/3dmodel\.model$/i.test(n)) ||
    fileNames.find((n) => /\.model$/i.test(n));
  if (rootModelKey) {
    try {
      const xml = await zip.files[rootModelKey].async('text');
      const m = parse3mfModelMetadataXml(xml);
      meta.modelTitle = m.modelTitle;
      meta.designer = m.designer;
      meta.description = m.description;
    } catch {
      // ignore
    }
  }

  // 2) Configurações técnicas do Bambu Studio / OrcaSlicer / MakerWorld
  const projectSettingsKey = fileNames.find((n) =>
    /metadata\/project_settings\.config$/i.test(n)
  );
  if (projectSettingsKey) {
    try {
      const jsonText = await zip.files[projectSettingsKey].async('text');
      const parsed = parseProjectSettingsJson(jsonText);
      Object.assign(meta, parsed);
    } catch {
      // ignore
    }
  }

  // 3) Contar plates (mesas) pelo model_settings.config ou plate_*.png
  const platePngs = fileNames.filter((n) => /metadata\/plate_\d+\.png$/i.test(n));
  if (platePngs.length > 0) {
    meta.plateCount = platePngs.length;
  } else {
    const modelSettingsKey = fileNames.find((n) =>
      /metadata\/model_settings\.config$/i.test(n)
    );
    if (modelSettingsKey) {
      try {
        const xml = await zip.files[modelSettingsKey].async('text');
        const plates = xml.match(/<plate\b/gi);
        if (plates && plates.length > 0) meta.plateCount = plates.length;
      } catch {
        // ignore
      }
    }
  }

  // 4) Miniatura da 1ª mesa (plate_1.png ou thumbnail)
  const thumbKey =
    fileNames.find((n) => /metadata\/plate_1\.png$/i.test(n)) ||
    fileNames.find((n) => /metadata\/thumbnail_middle\.png$/i.test(n)) ||
    fileNames.find((n) => /auxiliaries\/\.thumbnails\/.+\.png$/i.test(n));
  if (thumbKey) {
    try {
      const base64 = await zip.files[thumbKey].async('base64');
      if (base64 && base64.length < 400_000) {
        meta.thumbnailDataUrl = `data:image/png;base64,${base64}`;
      }
    } catch {
      // ignore
    }
  }

  return meta;
}

function signedTriangleVolume(
  v1: [number, number, number],
  v2: [number, number, number],
  v3: [number, number, number]
): number {
  const v321 = v3[0] * v2[1] * v1[2];
  const v231 = v2[0] * v3[1] * v1[2];
  const v312 = v3[0] * v1[1] * v2[2];
  const v132 = v1[0] * v3[1] * v2[2];
  const v213 = v2[0] * v1[1] * v3[2];
  const v123 = v1[0] * v2[1] * v3[2];
  return (-v321 + v231 + v312 - v132 - v213 + v123) / 6.0;
}

function get3mfUnitToMmScale(xmlText: string): number {
  const m = xmlText.match(/<model\b[^>]*unit=["']([^"']+)["']/i);
  const unit = (m?.[1] || 'millimeter').toLowerCase();
  switch (unit) {
    case 'micron':
      return 0.001;
    case 'millimeter':
      return 1;
    case 'centimeter':
      return 10;
    case 'inch':
      return 25.4;
    case 'foot':
      return 304.8;
    case 'meter':
      return 1000;
    default:
      return 1;
  }
}

/**
 * Calcula |det(M_3x3)| de uma matriz afim 3MF (12 números) — fator exato de escala de volume.
 */
export function get3mfTransformVolumeScale(transformAttr: string | null | undefined): number {
  if (!transformAttr) return 1;
  const nums = transformAttr
    .trim()
    .split(/\s+/)
    .map(Number);
  if (nums.length < 9 || nums.slice(0, 9).some((n) => Number.isNaN(n))) {
    return 1;
  }
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = nums;
  const det =
    m00 * (m11 * m22 - m12 * m21) -
    m01 * (m10 * m22 - m12 * m20) +
    m02 * (m10 * m21 - m11 * m20);
  return Math.abs(det);
}

interface ParsedModelObject {
  meshVolumeMm3: number;
  components: Array<{ path?: string; objectId: string; volumeScale: number }>;
}

/**
 * Faz o parse de um arquivo .model 3MF por objeto (usando regex rápido e seguro,
 * compatível tanto no navegador quanto em testes Node sem DOMParser).
 */
export function parse3mfModelObjects(xmlText: string): {
  unitScaleCubed: number;
  objects: Map<string, ParsedModelObject>;
  buildItems: Array<{ objectId: string; volumeScale: number; printable: boolean }>;
} {
  const unitScale = get3mfUnitToMmScale(xmlText);
  const unitScaleCubed = unitScale * unitScale * unitScale;
  const objects = new Map<string, ParsedModelObject>();

  const objectRegex = /<object\b([^>]*)>([\s\S]*?)<\/object>/gi;
  let objMatch: RegExpExecArray | null;
  while ((objMatch = objectRegex.exec(xmlText)) !== null) {
    const attrs = objMatch[1];
    const body = objMatch[2];
    const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    if (!idMatch) continue;
    const objId = idMatch[1];

    // Volume das malhas diretamente dentro deste <object>
    let meshVolTotal = 0;
    const meshRegex = /<mesh\b[^>]*>([\s\S]*?)<\/mesh>/gi;
    let meshMatch: RegExpExecArray | null;
    while ((meshMatch = meshRegex.exec(body)) !== null) {
      const meshBody = meshMatch[1];
      const verts: [number, number, number][] = [];
      const vRegex =
        /<vertex\b[^>]*x=["']([^"']+)["'][^>]*y=["']([^"']+)["'][^>]*z=["']([^"']+)["']/gi;
      let vm: RegExpExecArray | null;
      while ((vm = vRegex.exec(meshBody)) !== null) {
        verts.push([parseFloat(vm[1]), parseFloat(vm[2]), parseFloat(vm[3])]);
      }

      let meshVol = 0;
      const tRegex =
        /<triangle\b[^>]*v1=["'](\d+)["'][^>]*v2=["'](\d+)["'][^>]*v3=["'](\d+)["']/gi;
      let tm: RegExpExecArray | null;
      while ((tm = tRegex.exec(meshBody)) !== null) {
        const v1 = verts[parseInt(tm[1], 10)];
        const v2 = verts[parseInt(tm[2], 10)];
        const v3 = verts[parseInt(tm[3], 10)];
        if (!v1 || !v2 || !v3) continue;
        meshVol += signedTriangleVolume(v1, v2, v3);
      }
      meshVolTotal += Math.abs(meshVol) * unitScaleCubed;
    }

    // Referências <component> (produção 3MF multi-arquivo do Bambu Studio / MakerWorld)
    const components: ParsedModelObject['components'] = [];
    const compRegex = /<component\b([^>]*)\/?>/gi;
    let compMatch: RegExpExecArray | null;
    while ((compMatch = compRegex.exec(body)) !== null) {
      const cAttrs = compMatch[1];
      const cObjId = cAttrs.match(/\bobjectid=["']([^"']+)["']/i)?.[1];
      if (!cObjId) continue;
      const cPath = cAttrs.match(/\b(?:\w+:)?path=["']([^"']+)["']/i)?.[1];
      const cTransform = cAttrs.match(/\btransform=["']([^"']+)["']/i)?.[1];
      components.push({
        path: cPath ? cPath.replace(/^\/+/, '') : undefined,
        objectId: cObjId,
        volumeScale: get3mfTransformVolumeScale(cTransform),
      });
    }

    objects.set(objId, { meshVolumeMm3: meshVolTotal, components });
  }

  // Itens do <build> com suas matrizes de escala/transformação
  const buildItems: Array<{ objectId: string; volumeScale: number; printable: boolean }> = [];
  const buildSection = xmlText.match(/<build\b[^>]*>([\s\S]*?)<\/build>/i)?.[1];
  if (buildSection) {
    const itemRegex = /<item\b([^>]*)\/?>/gi;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(buildSection)) !== null) {
      const iAttrs = itemMatch[1];
      const objId = iAttrs.match(/\bobjectid=["']([^"']+)["']/i)?.[1];
      if (!objId) continue;
      const transform = iAttrs.match(/\btransform=["']([^"']+)["']/i)?.[1];
      const printableRaw = iAttrs.match(/\bprintable=["']([^"']+)["']/i)?.[1];
      buildItems.push({
        objectId: objId,
        volumeScale: get3mfTransformVolumeScale(transform),
        printable: printableRaw !== '0' && printableRaw?.toLowerCase() !== 'false',
      });
    }
  }

  return { unitScaleCubed, objects, buildItems };
}

/**
 * Calcula o volume real (em mm³) de um pacote .3mf respeitando <build>, <component>
 * e o determinante |det(M)| das matrizes de transformação (corrige escalas polegada/mm).
 */
export async function compute3mfZipVolumeMm3(zip: JSZip): Promise<number> {
  const fileNames = Object.keys(zip.files);
  const modelKeys = fileNames.filter((n) => /\.model$/i.test(n));
  if (modelKeys.length === 0) return 0;

  // Mapa case-insensitive: caminho normalizado -> dados parseados do .model
  const parsedModels = new Map<string, ReturnType<typeof parse3mfModelObjects>>();
  for (const key of modelKeys) {
    const xmlText = await zip.files[key].async('text');
    parsedModels.set(key.replace(/^\/+/, '').toLowerCase(), parse3mfModelObjects(xmlText));
  }

  const rootKey =
    modelKeys.find((n) => /^3d\/3dmodel\.model$/i.test(n))?.replace(/^\/+/, '').toLowerCase() ||
    modelKeys[0].replace(/^\/+/, '').toLowerCase();

  const rootModel = parsedModels.get(rootKey);

  const resolveObjectVolume = (
    modelKey: string,
    objectId: string,
    depth: number
  ): number => {
    if (depth > 10) return 0;
    const model = parsedModels.get(modelKey);
    const obj = model?.objects.get(objectId);
    if (!obj) return 0;
    let total = obj.meshVolumeMm3;
    for (const comp of obj.components) {
      const targetKey = comp.path ? comp.path.toLowerCase() : modelKey;
      total += resolveObjectVolume(targetKey, comp.objectId, depth + 1) * comp.volumeScale;
    }
    return total;
  };

  if (rootModel && rootModel.buildItems.length > 0) {
    let totalVol = 0;
    for (const item of rootModel.buildItems) {
      if (!item.printable) continue;
      totalVol += resolveObjectVolume(rootKey, item.objectId, 0) * item.volumeScale;
    }
    if (totalVol > 0) return totalVol;
  }

  // Fallback caso não exista seção <build>
  let fallbackVol = 0;
  for (const model of parsedModels.values()) {
    for (const obj of model.objects.values()) {
      fallbackVol += obj.meshVolumeMm3;
    }
  }
  return fallbackVol;
}

/**
 * Calcula o volume de um arquivo .model isolado (em mm³) via soma de tetraedros assinados.
 */
export function compute3mfModelVolumeMm3(xmlText: string): number {
  const parsed = parse3mfModelObjects(xmlText);
  if (parsed.buildItems.length > 0) {
    let total = 0;
    for (const item of parsed.buildItems) {
      if (!item.printable) continue;
      const obj = parsed.objects.get(item.objectId);
      if (obj) total += obj.meshVolumeMm3 * item.volumeScale;
    }
    if (total > 0) return total;
  }
  let totalVol = 0;
  for (const obj of parsed.objects.values()) {
    totalVol += obj.meshVolumeMm3;
  }
  return totalVol;
}

/**
 * Calcula o volume de um arquivo STL (Binário ou ASCII) em mm³.
 */
export function computeStlVolumeMm3(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  // Verifica se é STL binário (80-byte header + 4-byte uint32 triCount + 50 bytes/tri)
  if (buffer.byteLength >= 84) {
    const triCount = view.getUint32(80, true);
    const expectedLen = 84 + triCount * 50;
    if (expectedLen === buffer.byteLength) {
      let vol = 0;
      let offset = 84;
      for (let i = 0; i < triCount; i++) {
        offset += 12;
        const v1: [number, number, number] = [
          view.getFloat32(offset, true),
          view.getFloat32(offset + 4, true),
          view.getFloat32(offset + 8, true),
        ];
        offset += 12;
        const v2: [number, number, number] = [
          view.getFloat32(offset, true),
          view.getFloat32(offset + 4, true),
          view.getFloat32(offset + 8, true),
        ];
        offset += 12;
        const v3: [number, number, number] = [
          view.getFloat32(offset, true),
          view.getFloat32(offset + 4, true),
          view.getFloat32(offset + 8, true),
        ];
        offset += 12;
        offset += 2;
        vol += signedTriangleVolume(v1, v2, v3);
      }
      return Math.abs(vol);
    }
  }

  // Fallback ASCII STL
  const text = new TextDecoder().decode(buffer);
  const vertexRegex =
    /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
  const verts: [number, number, number][] = [];
  let match: RegExpExecArray | null;
  while ((match = vertexRegex.exec(text)) !== null) {
    verts.push([parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3])]);
  }
  let vol = 0;
  for (let i = 0; i + 2 < verts.length; i += 3) {
    vol += signedTriangleVolume(verts[i], verts[i + 1], verts[i + 2]);
  }
  return Math.abs(vol);
}

function estimateFromVolumeMm3(
  volumeMm3: number,
  sourceLabel: string,
  extra?: ThreeMfExtraMetadata
): SlicerParseResult {
  const volumeCm3 = volumeMm3 / 1000;
  // Usa infill + paredes reais do .3mf quando disponíveis para melhorar a estimativa
  const infillFrac =
    extra?.infillPercentNumber !== undefined
      ? Math.max(0.05, Math.min(1, extra.infillPercentNumber / 100))
      : 0.15;
  const wallBonus = extra?.wallLoops ? Math.min(0.4, extra.wallLoops * 0.065) : 0.2;
  const effectiveFill = Math.min(0.95, Math.max(0.2, infillFrac + wallBonus));

  const mainType = extra?.filamentTypes?.[0] || 'PLA';
  const density = /PETG/i.test(mainType)
    ? 1.27
    : /ABS|ASA/i.test(mainType)
      ? 1.05
      : /TPU/i.test(mainType)
        ? 1.21
        : 1.24;

  const estGrams = Math.max(1, Number((volumeCm3 * effectiveFill * density).toFixed(1)));
  // Ajusta estimativa de tempo se a camada for fina (ex: 0.16mm imprime ~20% mais devagar que 0.20mm)
  const layerMm = extra?.layerHeight ? parseFloat(extra.layerHeight) : 0.2;
  const speedFactor = layerMm > 0 && layerMm < 0.2 ? 0.2 / layerMm : 1;
  const estSeconds = Math.max(
    15 * 60,
    Math.round((estGrams / 14) * 3600 * Math.min(1.6, speedFactor))
  );

  return {
    slicer: sourceLabel,
    printer: extra?.printer || '',
    totalSeconds: estSeconds,
    totalGrams: estGrams,
    purgeGrams: 0,
    filaments: [
      {
        type: mainType,
        color: extra?.filamentColors?.[0] || '',
        grams: estGrams,
      },
    ],
    isEstimate: true,
    volumeCm3: Number(volumeCm3.toFixed(1)),
    layerHeight: extra?.layerHeight,
    nozzleDiameter: extra?.nozzleDiameter,
    wallLoops: extra?.wallLoops,
    infillDensity: extra?.infillDensity,
    plateCount: extra?.plateCount,
    modelTitle: extra?.modelTitle,
    designer: extra?.designer,
    description: extra?.description,
    thumbnailDataUrl: extra?.thumbnailDataUrl,
  };
}

function mergeExtraMeta(
  base: SlicerParseResult,
  extra: ThreeMfExtraMetadata
): SlicerParseResult {
  return {
    ...base,
    printer: base.printer || extra.printer || '',
    layerHeight: base.layerHeight || extra.layerHeight,
    nozzleDiameter: base.nozzleDiameter || extra.nozzleDiameter,
    wallLoops: base.wallLoops ?? extra.wallLoops,
    infillDensity: base.infillDensity || extra.infillDensity,
    plateCount: base.plateCount ?? extra.plateCount,
    modelTitle: base.modelTitle || extra.modelTitle,
    designer: base.designer || extra.designer,
    description: base.description || extra.description,
    thumbnailDataUrl: base.thumbnailDataUrl || extra.thumbnailDataUrl,
  };
}

async function parseGcodeFile(file: File): Promise<SlicerParseResult> {
  const CHUNK = 300 * 1024;
  let text = '';
  if (file.size <= CHUNK * 2) {
    text = await file.text();
  } else {
    const head = await file.slice(0, CHUNK).text();
    const tail = await file.slice(file.size - CHUNK).text();
    text = head + '\n' + tail;
  }
  return parseGcodeText(text);
}

async function parse3mfFile(file: File): Promise<SlicerParseResult> {
  const zip = await JSZip.loadAsync(file);
  const fileNames = Object.keys(zip.files);
  const extraMeta = await extract3mfExtraMetadata(zip);

  // 1) Tentar Metadata/slice_info.config (Bambu Studio / OrcaSlicer)
  const sliceInfoKey = fileNames.find((n) => /metadata\/slice_info\.config$/i.test(n));
  if (sliceInfoKey) {
    const xmlText = await zip.files[sliceInfoKey].async('text');
    const parsed = parseSliceInfoXml(xmlText);
    if (parsed.totalSeconds > 0 || parsed.totalGrams > 0) {
      return mergeExtraMeta(parsed, extraMeta);
    }
  }

  // 2) Tentar qualquer .gcode dentro do 3MF
  const gcodeKey = fileNames.find((n) => /\.gcode$/i.test(n));
  if (gcodeKey) {
    const gcodeText = await zip.files[gcodeKey].async('text');
    const parsed = parseGcodeText(gcodeText);
    if (parsed.totalSeconds > 0 || parsed.totalGrams > 0) {
      return mergeExtraMeta(parsed, extraMeta);
    }
  }

  // 3) Fallback: 3MF sem fatiar (calcular volume real da malha 3D respeitando matrizes de transformação)
  const modelKeys = fileNames.filter((n) => /\.model$/i.test(n));
  if (modelKeys.length === 0) {
    throw new Error('Nenhum modelo 3D ou G-code encontrado dentro do .3mf.');
  }

  const totalVolumeMm3 = await compute3mfZipVolumeMm3(zip);

  const label = extraMeta.layerHeight || extraMeta.infillDensity
    ? '3MF Perfil Bambu / MakerWorld'
    : '3MF Malha 3D';

  return estimateFromVolumeMm3(totalVolumeMm3, label, extraMeta);
}

async function parseStlFile(file: File): Promise<SlicerParseResult> {
  const buffer = await file.arrayBuffer();
  const volumeMm3 = computeStlVolumeMm3(buffer);
  if (volumeMm3 <= 0) {
    throw new Error('Não foi possível calcular o volume desta malha STL.');
  }
  return estimateFromVolumeMm3(volumeMm3, 'STL Malha 3D');
}

export async function parseSlicerFile(file: File): Promise<SlicerParseResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.gcode')) {
    return parseGcodeFile(file);
  }
  if (lower.endsWith('.3mf')) {
    return parse3mfFile(file);
  }
  if (lower.endsWith('.stl')) {
    return parseStlFile(file);
  }
  throw new Error(
    'Formato não suportado. Envie um arquivo .gcode, .gcode.3mf, .3mf ou .stl.'
  );
}
