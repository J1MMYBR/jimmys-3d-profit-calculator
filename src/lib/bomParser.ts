import type { FinancialEntry } from '../types';
import { getFinancialEntryUnitCost } from './calculations';

export interface DetectedBomItem {
  id: string;
  rawLine: string;
  quantity: number;
  name: string;
  selected: boolean;
  unitPrice: number;
  matchedStockName?: string;
}

export interface DetectedPrintSpecs {
  nozzle?: string;
  layerHeight?: string;
  walls?: number;
  infill?: string;
  plates?: number;
  printHours?: number;
  printMinutes?: number;
}

export interface DescriptionParseResult {
  suggestedTitle?: string;
  specs: DetectedPrintSpecs;
  specsSummary: string;
  bomItems: DetectedBomItem[];
}

function normalizeTokens(str: string): string[] {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * Tenta encontrar um item compatível no estoque (Gestão Financeira) para sugerir o custo unitário.
 */
function findMatchingInventory(
  itemName: string,
  inventoryEntries: FinancialEntry[]
): { name: string; unitPrice: number } | null {
  if (!inventoryEntries.length) return null;
  const targetTokens = normalizeTokens(itemName);
  if (targetTokens.length === 0) return null;

  let best: { entry: FinancialEntry; score: number } | null = null;
  for (const entry of inventoryEntries) {
    const entryTokens = normalizeTokens(entry.description);
    if (entryTokens.length === 0) continue;

    let score = 0;
    for (const t of targetTokens) {
      if (entryTokens.some((et) => et === t || et.includes(t) || t.includes(et))) {
        score += /^(m\d|esp|inserto|parafuso|porca|nut|screw|bolt|led|sensor|mola|spring|ima|magnet|608)/.test(t)
          ? 3
          : 1;
      }
    }
    if (score >= 3 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }

  if (!best) return null;
  return {
    name: best.entry.description,
    unitPrice: Number(getFinancialEntryUnitCost(best.entry).toFixed(2)),
  };
}

const HARDWARE_KEYWORDS =
  /\b(m[2-8](?:\s*x\s*\d+(?:-\d+)?(?:mm)?)?|nut|nuts|porca|porcas|screw|screws|bolt|bolts|parafuso|parafusos|nail|nails|prego|pregos|hinge|dobradi[cç]a|washer|arruela|insert|inserts|inserto|insertos|spring|mola|magnet|magnets|im[aã]s?|bearing|rolamento|608|esp32|esp-?32|arduino|raspberry|sensor|led|switch|interruptor|battery|bateria|usb-?c|cable|cabo|o-?ring|rod|haste|pin|pino|glue|cola|rubber|silicone)\b/i;

const BOM_SECTION_HEADER =
  /^(?:you(?:\s+will)?\s+need|what\s+you\s+need|bom|bill\s+of\s+materials|hardware(?:\s+needed|\s+required)?|parts(?:\s+needed|\s+list)?|materials?(?:\s+needed)?|required\s+parts|voc[eê]\s+(?:vai\s+)?precisa(?:r)?|lista\s+de\s+(?:materiais|pe[cç]as)|itens?\s+necess[aá]rios?|parafusos)\s*:?\s*$/i;

const NON_BOM_SECTION_HEADER =
  /^(?:printed\s+with|print\s+settings?|configura[cç][õo]es|assembly|montagem|notes?|observa[cç][õo]es|changelog|updates?|license|licen[cç]a|credits?|remix|instructions?)\s*:?/i;

/**
 * Analisa a descrição embutida em arquivos .3mf (ex.: MakerWorld / Bambu Studio)
 * para extrair especificações e lista de peças/hardware (BOM), cruzando com o estoque.
 */
export function parseDescriptionAndBom(
  rawText: string,
  inventoryEntries: FinancialEntry[] = []
): DescriptionParseResult {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim());
  const nonEmptyLines = lines.filter(Boolean);

  let suggestedTitle: string | undefined;
  if (
    nonEmptyLines.length > 0 &&
    nonEmptyLines[0].length >= 3 &&
    nonEmptyLines[0].length <= 80 &&
    !BOM_SECTION_HEADER.test(nonEmptyLines[0]) &&
    !NON_BOM_SECTION_HEADER.test(nonEmptyLines[0]) &&
    !/^https?:\/\//i.test(nonEmptyLines[0]) &&
    !/^\d+\s*x?\s+/i.test(nonEmptyLines[0])
  ) {
    suggestedTitle = nonEmptyLines[0];
  }

  const specs: DetectedPrintSpecs = {};
  const nozzleMatch = rawText.match(
    /(\d+(?:[.,]\d+)?)\s*mm\s*(?:nozzle|bico)|(?:nozzle|bico)\s*:?\s*(\d+(?:[.,]\d+)?)\s*mm/i
  );
  if (nozzleMatch) {
    specs.nozzle = `${(nozzleMatch[1] || nozzleMatch[2]).replace(',', '.')}mm`;
  }

  const layerMatch = rawText.match(
    /(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*layer(?:\s*height)?|(?:altura\s+de\s+camada|camada|layer\s*height)\s*:?\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?/i
  );
  if (layerMatch) {
    const val = (layerMatch[1] || layerMatch[2]).replace(',', '.');
    if (Number(val) > 0 && Number(val) <= 1.2) {
      specs.layerHeight = `${val}mm`;
    }
  }

  const wallsMatch = rawText.match(
    /(\d+)\s*(?:walls?|wall\s*loops?|perimeters?|paredes?)|(?:walls?|paredes?)\s*:?\s*(\d+)/i
  );
  if (wallsMatch) {
    specs.walls = Number(wallsMatch[1] || wallsMatch[2]);
  }

  const infillMatch = rawText.match(
    /(\d+)\s*%\s*(?:infill|preenchimento)|(?:infill|preenchimento)\s*:?\s*(\d+)\s*%/i
  );
  if (infillMatch) {
    specs.infill = `${infillMatch[1] || infillMatch[2]}%`;
  }

  const platesMatch = rawText.match(/(\d+)\s*plates?/i);
  if (platesMatch) {
    specs.plates = Number(platesMatch[1]);
  }

  const hmMatch = rawText.match(/\b(\d+)\s*h(?:ours?|oras?)?\s*(\d+)\s*m(?:in)?\b/i);
  if (hmMatch) {
    specs.printHours = Number(hmMatch[1]);
    specs.printMinutes = Number(hmMatch[2]);
  } else {
    const decHMatch = rawText.match(/\b(\d+[.,]\d+)\s*h(?:ours?|oras?)?\b/i);
    if (decHMatch) {
      const totalMin = Math.round(parseFloat(decHMatch[1].replace(',', '.')) * 60);
      specs.printHours = Math.floor(totalMin / 60);
      specs.printMinutes = totalMin % 60;
    }
  }

  const bomItems: DetectedBomItem[] = [];
  let inBomSection = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      inBomSection = false;
      continue;
    }

    if (BOM_SECTION_HEADER.test(line)) {
      inBomSection = true;
      continue;
    }

    if (NON_BOM_SECTION_HEADER.test(line)) {
      inBomSection = false;
      continue;
    }

    if (/^https?:\/\//i.test(line) || line.length > 90) continue;

    const stripped = line.replace(/^[-*•▪▸]\s*/, '').trim();
    const parenQtyMatch =
      stripped.match(/^\(?[xX](\d+)\)?\s+(.+)$/) ||
      stripped.match(/^\((\d+)[xX]?\)\s+(.+)$/);
    const qtyMatch =
      parenQtyMatch || stripped.match(/^(\d+)\s*(?:x|un\.?|pcs?\.?)?\s+(.+)$/i);
    const hasHardwareKeyword = HARDWARE_KEYWORDS.test(stripped);

    if ((inBomSection && (qtyMatch || stripped.length <= 50)) || (qtyMatch && hasHardwareKeyword)) {
      const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
      const itemName = (qtyMatch ? qtyMatch[2] : stripped).trim();

      if (
        /^(?:walls?|paredes?|plates?|perimeters?|infill|layer|nozzle|bico|hours?|horas?)\b/i.test(
          itemName
        )
      ) {
        continue;
      }

      const matched = findMatchingInventory(itemName, inventoryEntries);
      bomItems.push({
        id: `bom_${i}_${itemName.slice(0, 12)}`,
        rawLine: stripped,
        quantity: qty,
        name: qty > 1 ? `${qty}x ${itemName}` : itemName,
        selected: true,
        unitPrice: matched ? matched.unitPrice : 0,
        matchedStockName: matched?.name,
      });
    }
  }

  const specParts: string[] = [];
  if (specs.nozzle) specParts.push(`Bico ${specs.nozzle}`);
  if (specs.layerHeight) specParts.push(`Camada ${specs.layerHeight}`);
  if (specs.walls) specParts.push(`${specs.walls} paredes`);
  if (specs.infill) specParts.push(`Infill ${specs.infill}`);
  if (specs.plates) specParts.push(`${specs.plates} plate(s)`);

  return {
    suggestedTitle,
    specs,
    specsSummary: specParts.join(' • '),
    bomItems,
  };
}
