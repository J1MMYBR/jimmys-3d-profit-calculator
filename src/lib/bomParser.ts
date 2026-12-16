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

export interface BookmarkletFilament {
  type?: string;
  color?: string;
  grams: number;
}

export interface BookmarkletImportPayload {
  title?: string;
  url?: string;
  description?: string;
  profileTitle?: string;
  printHours?: number;
  printMinutes?: number;
  weightGrams?: number;
  filaments?: BookmarkletFilament[];
}

/**
 * Extrai o nome da plataforma a partir de uma URL de modelo 3D.
 */
export function getSourceSiteLabel(url: string): string {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('makerworld')) return 'MakerWorld';
    if (host.includes('printables')) return 'Printables';
    if (host.includes('thingiverse')) return 'Thingiverse';
    if (host.includes('cults3d')) return 'Cults3D';
    if (host.includes('thangs')) return 'Thangs';
    if (host.includes('myminifactory')) return 'MyMiniFactory';
    if (host.includes('github')) return 'GitHub';
    return host;
  } catch {
    return 'Link Externo';
  }
}

/**
 * Extrai um nome sugerido de projeto a partir de links do MakerWorld, Printables, Cults3D etc.
 * Ex: https://makerworld.com/en/models/573679-airsoft-speedloader-m4-ar15 -> "Airsoft Speedloader M4 Ar15"
 */
export function extractModelNameFromUrl(url: string): string {
  try {
    const parsed = new URL(url.trim());
    const segments = parsed.pathname.split('/').filter(Boolean);
    // Procura segmento com slug após /models/, /model/, /thing: etc.
    const candidate = [...segments]
      .reverse()
      .find((seg) => /[a-zA-Z]{2,}/.test(seg) && !/^(en|pt|models?|files?|3d-model|details?)$/i.test(seg));

    if (!candidate) return '';

    const cleaned = decodeURIComponent(candidate)
      .replace(/^\d+[-_]+/, '') // remove ID numérico inicial (ex: 573679-)
      .replace(/[-_]+/g, ' ')
      .trim();

    if (!cleaned) return '';

    return cleaned
      .split(/\s+/)
      .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
      .join(' ');
  } catch {
    return '';
  }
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
        // Prioriza tokens específicos como m3, m6, esp32, inserto, led, sensor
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
 * Analisa uma descrição colada (ex.: MakerWorld / Printables) e extrai:
 * - Título sugerido
 * - Parâmetros de impressão (bico, camada, paredes, infill, tempo)
 * - Lista de peças/hardware (BOM) com sugestão de custo baseada no estoque.
 */
export function parseDescriptionAndBom(
  rawText: string,
  inventoryEntries: FinancialEntry[] = []
): DescriptionParseResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim());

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

  // 1) Extrair especificações técnicas de impressão do texto completo
  const specs: DetectedPrintSpecs = {};
  const nozzleMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*mm\s*(?:nozzle|bico)|(?:nozzle|bico)\s*:?\s*(\d+(?:[.,]\d+)?)\s*mm/i);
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

  // Tempo de impressão (ex: "5.9 h", "6h 30m", "2h 15min")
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

  // 2) Extrair lista de peças / hardware (BOM)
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

    // Ignorar URLs ou linhas muito longas de parágrafo
    if (/^https?:\/\//i.test(line) || line.length > 90) continue;

    // Remover marcadores de lista (-, *, •)
    const stripped = line.replace(/^[-*•▪▸]\s*/, '').trim();

    // Formatos suportados:
    // - "6 m3x10mm", "4x insertos M3", "1 half pen spring", "2 pcs M6 nut"
    // - "(x2) 1.5cm thin wood screws", "(2x) M3 nut", "x2 spring"
    const parenQtyMatch = stripped.match(/^\(?[xX](\d+)\)?\s+(.+)$/) ||
      stripped.match(/^\((\d+)[xX]?\)\s+(.+)$/);
    const qtyMatch = parenQtyMatch || stripped.match(/^(\d+)\s*(?:x|un\.?|pcs?\.?)?\s+(.+)$/i);
    const hasHardwareKeyword = HARDWARE_KEYWORDS.test(stripped);

    if ((inBomSection && (qtyMatch || stripped.length <= 50)) || (qtyMatch && hasHardwareKeyword)) {
      const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
      const itemName = (qtyMatch ? qtyMatch[2] : stripped).trim();

      // Evitar falsos positivos de specs (ex: "3 walls", "1 plate", "0.4mm nozzle")
      if (/^(?:walls?|paredes?|plates?|perimeters?|infill|layer|nozzle|bico|hours?|horas?)\b/i.test(itemName)) {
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

/**
 * Monta o código JS de um Bookmarklet que lê Título, Descrição, Perfil, Peso (g),
 * Tempo e Filamentos direto do __NEXT_DATA__ do MakerWorld (com fallback DOM para
 * Printables, Thingiverse e outros sites) e abre esta calculadora já preenchida.
 */
export function buildBookmarkletCode(appBaseUrl: string): string {
  const cleanBase = appBaseUrl.split('#')[0].split('?')[0];
  const fnBody = `(function(){try{
var u=location.href,t='',desc='',pt='',ph=0,pm=0,wg=0,fils=[];
function h2t(h){if(!h)return'';var d=document.createElement('div');d.innerHTML=String(h).replace(/<\\s*br\\s*\\/?>/gi,'\\n').replace(/<\\s*\\/p\\s*>/gi,'\\n').replace(/<\\s*li\\b[^>]*>/gi,'\\n- ');return(d.innerText||d.textContent||'').replace(/\\n{3,}/g,'\\n\\n').trim();}
var nd=window.__NEXT_DATA__;
if(!nd){var s=document.getElementById('__NEXT_DATA__');if(s&&s.textContent){try{nd=JSON.parse(s.textContent);}catch(e){}}}
if(nd){
  var found=null,seen=[];
  (function walk(o,d){
    if(!o||typeof o!=='object'||d>7||found)return;
    if(seen.indexOf(o)!==-1)return;seen.push(o);
    if(typeof o.title==='string'&&o.title.length>1&&(typeof o.summary==='string'||Array.isArray(o.instances))){found=o;return;}
    for(var k in o){if(Object.prototype.hasOwnProperty.call(o,k))walk(o[k],d+1);}
  })(nd,0);
  if(found){
    if(found.title)t=found.title.trim();
    if(found.summary)desc=h2t(found.summary);
    if(Array.isArray(found.instances)&&found.instances.length){
      var pidM=location.hash.match(/profileId-(\\d+)/i);
      var pid=pidM?pidM[1]:'';
      var inst=(pid&&found.instances.find(function(x){return String(x.id)===pid;}))||found.instances[0];
      if(inst){
        if(inst.title)pt=String(inst.title).trim();
        var pred=Number(inst.prediction||inst.extExtension&&inst.extExtension.prediction||0);
        if(pred>0){var tm=Math.round(pred/60);ph=Math.floor(tm/60);pm=tm%60;}
        var w=Number(inst.weight||inst.extExtension&&inst.extExtension.weight||0);
        if(w>0)wg=Math.round(w*10)/10;
        var pls=inst.plates||(inst.extExtension&&inst.extExtension.plates);
        if(Array.isArray(pls)){
          var fmap={};
          pls.forEach(function(pl){
            (pl.filaments||[]).forEach(function(f){
              var fg=Number(f.usedG||f.used_g||0);
              if(fg>0){var key=(f.type||'PLA')+'|'+(f.color||'');fmap[key]=(fmap[key]||0)+fg;}
            });
          });
          for(var fk in fmap){var parts=fk.split('|');fils.push({type:parts[0],color:parts[1],grams:Math.round(fmap[fk]*10)/10});}
        }
        if(!wg&&fils.length){wg=Math.round(fils.reduce(function(a,b){return a+b.grams;},0)*10)/10;}
        if(inst.summary&&!desc)desc=h2t(inst.summary);
      }
    }
  }
}
if(!t){
  var h1=document.querySelector('h1');
  t=(h1&&h1.innerText.trim())||(document.querySelector('meta[property="og:title"]')&&document.querySelector('meta[property="og:title"]').content)||document.title||'';
  t=t.replace(/\\s*[-|]\\s*(MakerWorld|Printables|Thingiverse).*$/i,'').trim();
}
if(!desc){
  var hs=document.querySelectorAll('h1,h2,h3,h4,div,span');
  for(var j=0;j<hs.length;j++){
    var el=hs[j];
    if(el.children.length===0&&/^description$/i.test((el.innerText||'').trim())&&el.parentElement){
      var txt=(el.parentElement.innerText||'').replace(/^description\\s*/i,'').trim();
      if(txt.length>20){desc=txt;break;}
    }
  }
}
if(!desc){
  var sels=['.rich_text_show','.rich-text','[class*="richText"]','[class*="rich_text"]','[data-testid*="description"]','[class*="description"]','[class*="Description"]','article'];
  for(var i=0;i<sels.length;i++){
    var e2=document.querySelector(sels[i]);
    if(e2&&e2.innerText&&e2.innerText.trim().length>25){desc=e2.innerText.trim();break;}
  }
}
if(!desc){var md=document.querySelector('meta[name="description"]');desc=(md&&md.content)||'';}
desc=desc.slice(0,2200);
if(!ph&&!pm){
  var bt=document.body?document.body.innerText:'';
  var hm=bt.match(/(\\d+)\\s*h\\s*(\\d+)\\s*m/i);
  if(hm){ph=+hm[1];pm=+hm[2];}
  else{var dh=bt.match(/(\\d+[.,]\\d+)\\s*h\\b/i);if(dh){var tm2=Math.round(parseFloat(dh[1].replace(',','.'))*60);ph=Math.floor(tm2/60);pm=tm2%60;}}
}
var payload={title:t,url:u,description:desc||undefined,profileTitle:pt||undefined,printHours:ph||undefined,printMinutes:pm||undefined,weightGrams:wg||undefined,filaments:fils.length?fils:undefined};
var b64=btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
window.open(${JSON.stringify(cleanBase)}+'#import='+encodeURIComponent(b64),'_blank');
}catch(e){alert('Erro ao capturar dados: '+e.message);}})();`
    .replace(/\n\s*/g, '');
  return `javascript:${fnBody}`;
}

/**
 * Decodifica o payload enviado pelo Bookmarklet via hash (#import=...) ou query (?import=...).
 */
export function decodeBookmarkletPayload(
  hash: string,
  search: string = ''
): BookmarkletImportPayload | null {
  try {
    let raw = '';
    const hashMatch = hash.match(/import=([^&]+)/);
    if (hashMatch) {
      raw = decodeURIComponent(hashMatch[1]);
    } else {
      const params = new URLSearchParams(search);
      raw = params.get('import') || '';
    }
    if (!raw) return null;

    const jsonStr = decodeURIComponent(escape(atob(raw)));
    const parsed = JSON.parse(jsonStr) as BookmarkletImportPayload;
    if (!parsed || typeof parsed !== 'object') return null;
    const filaments = Array.isArray(parsed.filaments)
      ? parsed.filaments
          .filter((f) => f && typeof f.grams === 'number' && f.grams > 0)
          .map((f) => ({
            type: typeof f.type === 'string' ? f.type : 'PLA',
            color: typeof f.color === 'string' ? f.color : '',
            grams: Number(f.grams),
          }))
      : undefined;

    return {
      title: typeof parsed.title === 'string' ? parsed.title.trim() : undefined,
      url: typeof parsed.url === 'string' ? parsed.url.trim() : undefined,
      description:
        typeof parsed.description === 'string' ? parsed.description.trim() : undefined,
      profileTitle:
        typeof parsed.profileTitle === 'string' ? parsed.profileTitle.trim() : undefined,
      printHours:
        typeof parsed.printHours === 'number' && parsed.printHours >= 0
          ? parsed.printHours
          : undefined,
      printMinutes:
        typeof parsed.printMinutes === 'number' && parsed.printMinutes >= 0
          ? parsed.printMinutes
          : undefined,
      weightGrams:
        typeof parsed.weightGrams === 'number' && parsed.weightGrams > 0
          ? parsed.weightGrams
          : undefined,
      filaments: filaments && filaments.length > 0 ? filaments : undefined,
    };
  } catch {
    return null;
  }
}
