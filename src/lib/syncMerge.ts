import type { AppState } from '../types';

/**
 * Merge de 3 vias (base × local × remoto) para sincronizar o estado entre aparelhos sem perder dados.
 *
 * - `base` é o último estado que este aparelho sabe estar igual à nuvem.
 * - O que só mudou de um lado é aplicado; o que mudou igual dos dois lados é mantido.
 * - Listas de objetos com `id` (projetos, pedidos, lançamentos, filamentos, canais) são mescladas
 *   item a item: inclusões dos dois lados são preservadas; exclusões só valem se o outro lado
 *   não editou o item (edição vence exclusão, para não perder dados).
 * - Objetos são mesclados campo a campo; se o mesmo campo mudou dos dois lados com valores
 *   diferentes, vence o valor local e o conflito é contado.
 */

type Json = unknown;

export interface MergeResult {
  state: AppState;
  /** Campos editados nos dois aparelhos com valores diferentes (mantido o valor local) */
  conflicts: number;
}

/** JSON com chaves ordenadas, para comparar objetos independentemente da ordem das chaves. */
export function stableStringify(value: Json): string {
  if (value === undefined) return 'undefined';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Record<string, Json>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function isEqual(a: Json, b: Json): boolean {
  if (a === b) return true;
  return stableStringify(a) === stableStringify(b);
}

function isPlainObject(v: Json): v is Record<string, Json> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

type WithId = { id: string } & Record<string, Json>;

function isIdArray(v: Json): v is WithId[] {
  return (
    Array.isArray(v) &&
    v.every((item) => isPlainObject(item) && typeof item.id === 'string' && item.id !== '')
  );
}

const ABSENT = Symbol('absent');
type Maybe<T> = T | typeof ABSENT;

class Merger {
  conflicts = 0;

  value(base: Maybe<Json>, local: Json, remote: Json): Json {
    if (isEqual(local, remote)) return local;
    if (base !== ABSENT && isEqual(local, base)) return remote;
    if (base !== ABSENT && isEqual(remote, base)) return local;

    // Os dois lados mudaram: tenta mesclar a estrutura antes de declarar conflito
    if (isIdArray(local) && isIdArray(remote)) {
      const baseList = base !== ABSENT && isIdArray(base) ? base : [];
      return this.list(baseList, local, remote);
    }
    if (isPlainObject(local) && isPlainObject(remote)) {
      const baseObj = base !== ABSENT && isPlainObject(base) ? base : {};
      return this.object(baseObj, local, remote);
    }

    this.conflicts++;
    return local;
  }

  object(
    base: Record<string, Json>,
    local: Record<string, Json>,
    remote: Record<string, Json>
  ): Record<string, Json> {
    const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
    const out: Record<string, Json> = {};
    for (const key of keys) {
      const b: Maybe<Json> = key in base ? base[key] : ABSENT;
      const merged = this.value(b, local[key], remote[key]);
      if (merged !== undefined) out[key] = merged;
    }
    return out;
  }

  list(base: WithId[], local: WithId[], remote: WithId[]): WithId[] {
    const baseMap = new Map(base.map((x) => [x.id, x]));
    const localMap = new Map(local.map((x) => [x.id, x]));
    const remoteMap = new Map(remote.map((x) => [x.id, x]));
    const out: WithId[] = [];

    // Itens novos da nuvem vão para o topo (a lista é ordenada do mais recente para o mais antigo)
    for (const r of remote) {
      if (localMap.has(r.id)) continue;
      const b = baseMap.get(r.id);
      if (b && isEqual(r, b)) continue; // excluído neste aparelho e intacto na nuvem
      out.push(r); // novo na nuvem, ou editado na nuvem e excluído aqui (edição vence)
    }

    for (const l of local) {
      const r = remoteMap.get(l.id);
      const b = baseMap.get(l.id);
      if (!r) {
        if (b && isEqual(l, b)) continue; // excluído na nuvem e intacto aqui
        out.push(l); // novo aqui, ou editado aqui e excluído na nuvem (edição vence)
        continue;
      }
      out.push(this.value(b ?? ABSENT, l, r) as WithId);
    }

    return out;
  }
}

function stripMeta(state: AppState): Omit<AppState, 'updatedAt'> {
  const { updatedAt: _ignored, ...rest } = state;
  return rest;
}

/** Compara dois estados ignorando o carimbo `updatedAt`. */
export function isSameAppState(a: AppState, b: AppState): boolean {
  return isEqual(stripMeta(a), stripMeta(b));
}

/**
 * Mescla o estado local com o remoto a partir da base comum.
 * Sem base (`null`), faz a união dos dois lados: nada é excluído e, em campos diferentes,
 * vence o valor local.
 */
export function mergeAppStates(
  base: AppState | null,
  local: AppState,
  remote: AppState
): MergeResult {
  const merger = new Merger();
  const merged = merger.value(
    base ? stripMeta(base) : ABSENT,
    stripMeta(local),
    stripMeta(remote)
  ) as Omit<AppState, 'updatedAt'>;
  return {
    state: { ...merged, updatedAt: new Date().toISOString() },
    conflicts: merger.conflicts,
  };
}
