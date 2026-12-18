import { describe, expect, it } from 'vitest';
import { isSameAppState, mergeAppStates, stableStringify } from '../syncMerge';
import { getDefaultState } from '../defaults';
import type { AppState, Project, ProjectOrder } from '../../types';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function makeOrder(id: string, salePrice: number): ProjectOrder {
  return {
    id,
    status: 'Vendido',
    quantity: 1,
    date: '2026-12-18',
    extraCost: 0,
    salePrice,
    marketplaceFeePercent: 0,
    unitCostSnapshot: 10,
    unitWearSnapshot: 1,
    unitHoursSnapshot: 1,
    createdAt: '2026-12-18T00:00:00Z',
  };
}

function withProject(state: AppState, id: string, patch: Partial<Project>): AppState {
  return {
    ...state,
    projects: state.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
  };
}

describe('syncMerge', () => {
  const base = getDefaultState();

  it('ignores key order and updatedAt when comparing states', () => {
    expect(stableStringify({ a: 1, b: 2 })).toBe(stableStringify({ b: 2, a: 1 }));
    expect(isSameAppState({ ...base, updatedAt: 'x' }, { ...clone(base), updatedAt: 'y' })).toBe(
      true
    );
  });

  it('takes the remote state when only the cloud changed', () => {
    const remote = withProject(clone(base), 'proj_demo_1', { name: 'Editado no celular' });
    const { state, conflicts } = mergeAppStates(base, clone(base), remote);
    expect(conflicts).toBe(0);
    expect(isSameAppState(state, remote)).toBe(true);
  });

  it('keeps the local state when only this device changed', () => {
    const local = withProject(clone(base), 'proj_demo_1', { name: 'Editado no PC' });
    const { state } = mergeAppStates(base, local, clone(base));
    expect(isSameAppState(state, local)).toBe(true);
  });

  it('merges different fields of the same project edited on two devices', () => {
    const local = withProject(clone(base), 'proj_demo_1', { notes: 'Nota do PC' });
    const remote = withProject(clone(base), 'proj_demo_1', { marginPercent: 150 });
    const { state, conflicts } = mergeAppStates(base, local, remote);
    const p = state.projects.find((x) => x.id === 'proj_demo_1')!;
    expect(conflicts).toBe(0);
    expect(p.notes).toBe('Nota do PC');
    expect(p.marginPercent).toBe(150);
  });

  it('keeps projects and orders created on both devices', () => {
    const newLocal: Project = { ...clone(base.projects[2]), id: 'proj_local', name: 'Novo PC' };
    const newRemote: Project = {
      ...clone(base.projects[2]),
      id: 'proj_remote',
      name: 'Novo celular',
    };
    const local = withProject(
      { ...clone(base), projects: [newLocal, ...clone(base.projects)] },
      'proj_demo_1',
      { orders: [makeOrder('ord_pc', 100)] }
    );
    const remote = withProject(
      { ...clone(base), projects: [newRemote, ...clone(base.projects)] },
      'proj_demo_1',
      { orders: [makeOrder('ord_cel', 200)] }
    );

    const { state, conflicts } = mergeAppStates(base, local, remote);
    expect(conflicts).toBe(0);
    const ids = state.projects.map((p) => p.id);
    expect(ids).toContain('proj_local');
    expect(ids).toContain('proj_remote');
    expect(ids).toHaveLength(base.projects.length + 2);
    const orders = state.projects.find((p) => p.id === 'proj_demo_1')!.orders ?? [];
    expect(orders.map((o) => o.id).sort()).toEqual(['ord_cel', 'ord_pc']);
  });

  it('applies deletions only when the other side did not edit the item', () => {
    // Excluído na nuvem e intacto aqui: some
    const remoteDeleted = {
      ...clone(base),
      projects: base.projects.filter((p) => p.id !== 'proj_demo_3'),
    };
    const r1 = mergeAppStates(base, clone(base), remoteDeleted);
    expect(r1.state.projects.some((p) => p.id === 'proj_demo_3')).toBe(false);

    // Excluído na nuvem mas editado aqui: a edição vence (nada se perde)
    const localEdited = withProject(clone(base), 'proj_demo_3', { notes: 'Editado no PC' });
    const r2 = mergeAppStates(base, localEdited, remoteDeleted);
    expect(r2.state.projects.find((p) => p.id === 'proj_demo_3')?.notes).toBe('Editado no PC');

    // Excluído aqui mas editado na nuvem: a edição da nuvem volta
    const localDeleted = {
      ...clone(base),
      projects: base.projects.filter((p) => p.id !== 'proj_demo_3'),
    };
    const remoteEdited = withProject(clone(base), 'proj_demo_3', { notes: 'Editado no celular' });
    const r3 = mergeAppStates(base, localDeleted, remoteEdited);
    expect(r3.state.projects.find((p) => p.id === 'proj_demo_3')?.notes).toBe(
      'Editado no celular'
    );
  });

  it('keeps the local value and counts a conflict when the same field changed on both sides', () => {
    const local = withProject(clone(base), 'proj_demo_1', { name: 'Nome PC' });
    const remote = withProject(clone(base), 'proj_demo_1', { name: 'Nome celular' });
    const { state, conflicts } = mergeAppStates(base, local, remote);
    expect(conflicts).toBe(1);
    expect(state.projects.find((p) => p.id === 'proj_demo_1')!.name).toBe('Nome PC');
  });

  it('merges settings field by field and sales channels by id', () => {
    const local = clone(base);
    local.settings.taxPercent = 6;
    local.settings.salesChannels = [
      ...local.settings.salesChannels,
      { id: 'ch_elo7', name: 'Elo7', feePercent: 18, fixedFee: 0 },
    ];
    const remote = clone(base);
    remote.settings.energyPrice = 1.1;
    remote.settings.salesChannels = remote.settings.salesChannels.map((c) =>
      c.id === 'ch_shopee' ? { ...c, fixedFee: 5 } : c
    );

    const { state, conflicts } = mergeAppStates(base, local, remote);
    expect(conflicts).toBe(0);
    expect(state.settings.taxPercent).toBe(6);
    expect(state.settings.energyPrice).toBe(1.1);
    expect(state.settings.salesChannels.find((c) => c.id === 'ch_elo7')).toBeTruthy();
    expect(state.settings.salesChannels.find((c) => c.id === 'ch_shopee')!.fixedFee).toBe(5);
  });

  it('unions both sides without deleting anything when there is no common base', () => {
    const local = {
      ...clone(base),
      projects: [{ ...clone(base.projects[0]), id: 'proj_only_local' }],
    };
    const remote = {
      ...clone(base),
      projects: [{ ...clone(base.projects[1]), id: 'proj_only_remote' }],
    };
    const { state } = mergeAppStates(null, local, remote);
    const ids = state.projects.map((p) => p.id);
    expect(ids).toContain('proj_only_local');
    expect(ids).toContain('proj_only_remote');
  });
});
