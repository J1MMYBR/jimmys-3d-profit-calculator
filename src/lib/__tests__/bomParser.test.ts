import { describe, expect, it } from 'vitest';
import { parseDescriptionAndBom } from '../bomParser';
import type { FinancialEntry } from '../../types';

describe('bomParser', () => {
  it('parses MakerWorld description, specs, and BOM items with inventory price matching', () => {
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
});
