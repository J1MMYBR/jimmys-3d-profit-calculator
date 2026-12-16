import { describe, expect, it } from 'vitest';
import {
  buildBookmarkletCode,
  decodeBookmarkletPayload,
  extractModelNameFromUrl,
  getSourceSiteLabel,
  parseDescriptionAndBom,
} from '../bomParser';
import type { FinancialEntry } from '../../types';

describe('bomParser', () => {
  it('extracts clean model title and platform label from MakerWorld URL', () => {
    const url =
      'https://makerworld.com/en/models/573679-airsoft-speedloader-m4-ar15?from=search#profileId-493930';
    expect(getSourceSiteLabel(url)).toBe('MakerWorld');
    expect(extractModelNameFromUrl(url)).toBe('Airsoft Speedloader M4 Ar15');
  });

  it('parses MakerWorld description, specs, and BOM items (Airsoft speedloader example)', () => {
    const description = `
Airsoft speedloader m4/ar15

You need:
1 m3x30mm
6 m3x10mm
6 m3x10-20mm
1 m6x20
1 m6 nut
1 half pen spring

Printed with:
0.4mm nozzle, 3 Walls, 15% infill and 0.16 layer height.
`;

    const inventory: FinancialEntry[] = [
      {
        id: 'fin_1',
        type: 'payable',
        description: 'Parafusos M3 (Pacote 100un)',
        category: 'Estoque / Hardware',
        quantity: 100,
        totalAmount: 50, // R$ 0.50/un
        dueDate: '2026-12-10',
        status: 'settled',
        addToInventoryCatalog: true,
        createdAt: '2026-12-10T00:00:00Z',
      },
    ];

    const res = parseDescriptionAndBom(description, inventory);
    expect(res.suggestedTitle).toBe('Airsoft speedloader m4/ar15');
    expect(res.specs.nozzle).toBe('0.4mm');
    expect(res.specs.walls).toBe(3);
    expect(res.specs.infill).toBe('15%');
    expect(res.specs.layerHeight).toBe('0.16mm');
    expect(res.specsSummary).toContain('Bico 0.4mm');
    expect(res.specsSummary).toContain('Camada 0.16mm');
    expect(res.specsSummary).toContain('3 paredes');
    expect(res.specsSummary).toContain('Infill 15%');

    expect(res.bomItems).toHaveLength(6);
    expect(res.bomItems[0].quantity).toBe(1);
    expect(res.bomItems[0].name).toBe('m3x30mm');
    expect(res.bomItems[0].unitPrice).toBe(0.5);
    expect(res.bomItems[1].quantity).toBe(6);
    expect(res.bomItems[1].name).toBe('6x m3x10mm');
    expect(res.bomItems[5].name).toBe('half pen spring');
  });

  it('parses MakerWorld (x2) / (x1) BOM list format from decoded 3MF descriptions', () => {
    const desc = `
You will need:
- (x2) 1.5cm thin wood screws
- (x1) 2.5-3.0 cm spring with a diameter of about 5-6mm
- (x1) very thin nail to use as a hinge for the cap
`;
    const res = parseDescriptionAndBom(desc);
    expect(res.bomItems).toHaveLength(3);
    expect(res.bomItems[0].quantity).toBe(2);
    expect(res.bomItems[0].name).toBe('2x 1.5cm thin wood screws');
    expect(res.bomItems[1].quantity).toBe(1);
    expect(res.bomItems[1].name).toContain('spring');
    expect(res.bomItems[2].name).toContain('nail');
  });

  it('builds a syntactically valid bookmarklet and decodes UTF-8 base64 payloads', () => {
    const code = buildBookmarkletCode('https://j1mmybr.github.io/jimmys-3d-profit-calculator/');
    expect(code.startsWith('javascript:')).toBe(true);
    expect(code).toContain('j1mmybr.github.io/jimmys-3d-profit-calculator/');
    // Valida sintaxe JS do bookmarklet gerado
    expect(() => new Function(code.replace(/^javascript:/, ''))).not.toThrow();

    const payload = {
      title: 'Peça Café & Ação',
      url: 'https://makerworld.com/en/models/573679-airsoft-speedloader-m4-ar15',
      description: 'You need:\n2 m3x10mm',
      profileTitle: '0.2mm layer, 2 walls, 15% infill',
      printHours: 5,
      printMinutes: 54,
      weightGrams: 48.5,
      filaments: [{ type: 'PLA', color: '#4B5320', grams: 48.5 }],
    };
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const decoded = decodeBookmarkletPayload(`#import=${encodeURIComponent(b64)}`);
    expect(decoded).toEqual(payload);
  });
});
