import JSZip from 'jszip';
import type { ParsedSlicerFilament, SlicerParseResult } from '../types';

export function parseDurationToSeconds(str: string): number {
  if (!str) return 0;
  const clean = str.trim();
  if (/^\d+(\.\d+)?$/.test(clean)) return Math.round(Number(clean));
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

  // Altura de camada (informativo)
  const layerMatch =
    text.match(/;\s*layer_height\s*=\s*([\d.]+)/i) ||
    text.match(/;\s*Layer height:\s*([\d.]+)/i);
  const layerHeight = layerMatch ? `${layerMatch[1]}mm` : undefined;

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

/**
 * Calcula o volume de um arquivo .model do formato 3MF (em mm³) via soma de tetraedros assinados.
 */
export function compute3mfModelVolumeMm3(xmlText: string): number {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  let totalVol = 0;

  doc.querySelectorAll('mesh').forEach((mesh) => {
    const verts: [number, number, number][] = [];
    mesh.querySelectorAll('vertices > vertex').forEach((v) => {
      verts.push([
        parseFloat(v.getAttribute('x') || '0'),
        parseFloat(v.getAttribute('y') || '0'),
        parseFloat(v.getAttribute('z') || '0'),
      ]);
    });
    let meshVol = 0;
    mesh.querySelectorAll('triangles > triangle').forEach((t) => {
      const v1 = verts[parseInt(t.getAttribute('v1') || '-1', 10)];
      const v2 = verts[parseInt(t.getAttribute('v2') || '-1', 10)];
      const v3 = verts[parseInt(t.getAttribute('v3') || '-1', 10)];
      if (!v1 || !v2 || !v3) return;
      meshVol += signedTriangleVolume(v1, v2, v3);
    });
    totalVol += Math.abs(meshVol);
  });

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
        // Pular normal (12 bytes)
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
        // Attribute byte count (2 bytes)
        offset += 2;
        vol += signedTriangleVolume(v1, v2, v3);
      }
      return Math.abs(vol);
    }
  }

  // Fallback ASCII STL
  const text = new TextDecoder().decode(buffer);
  const vertexRegex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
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

function estimateFromVolumeMm3(volumeMm3: number, sourceLabel: string): SlicerParseResult {
  const volumeCm3 = volumeMm3 / 1000;
  // ~35% preenchimento efetivo (paredes + infill) * 1.24 g/cm³ (PLA)
  const estGrams = Math.max(1, Number((volumeCm3 * 0.35 * 1.24).toFixed(1)));
  // ~14g/hora, mínimo 15 min
  const estSeconds = Math.max(15 * 60, Math.round((estGrams / 14) * 3600));

  return {
    slicer: sourceLabel,
    printer: '',
    totalSeconds: estSeconds,
    totalGrams: estGrams,
    purgeGrams: 0,
    filaments: [{ type: 'PLA', color: '', grams: estGrams }],
    isEstimate: true,
    volumeCm3: Number(volumeCm3.toFixed(1)),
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

  // 1) Tentar Metadata/slice_info.config (Bambu Studio / OrcaSlicer)
  const sliceInfoKey = fileNames.find((n) => /metadata\/slice_info\.config$/i.test(n));
  if (sliceInfoKey) {
    const xmlText = await zip.files[sliceInfoKey].async('text');
    const parsed = parseSliceInfoXml(xmlText);
    if (parsed.totalSeconds > 0 || parsed.totalGrams > 0) {
      return parsed;
    }
  }

  // 2) Tentar qualquer .gcode dentro do 3MF
  const gcodeKey = fileNames.find((n) => /\.gcode$/i.test(n));
  if (gcodeKey) {
    const gcodeText = await zip.files[gcodeKey].async('text');
    const parsed = parseGcodeText(gcodeText);
    if (parsed.totalSeconds > 0 || parsed.totalGrams > 0) {
      return parsed;
    }
  }

  // 3) Fallback: 3MF sem fatiar (calcular volume da malha 3D)
  const modelKeys = fileNames.filter((n) => /\.model$/i.test(n));
  if (modelKeys.length === 0) {
    throw new Error('Nenhum modelo 3D ou G-code encontrado dentro do .3mf.');
  }

  let totalVolumeMm3 = 0;
  for (const key of modelKeys) {
    const xmlText = await zip.files[key].async('text');
    totalVolumeMm3 += compute3mfModelVolumeMm3(xmlText);
  }

  return estimateFromVolumeMm3(totalVolumeMm3, '3MF Malha 3D');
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
