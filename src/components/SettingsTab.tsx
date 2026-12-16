import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  CatalogFilament,
  GistSyncConfig,
  PaymentType,
  PrinterSettings,
  SyncStatus,
} from '../types';
import {
  formatBRL,
  getAmortizationPerHour,
  getPrinterTotalValue,
} from '../lib/calculations';
import {
  CloudSyncCard,
  type GistConflictInfo,
  type StorageStatsInfo,
} from './CloudSyncCard';

interface SettingsTabProps {
  settings: PrinterSettings;
  filaments: CatalogFilament[];
  gistConfig: GistSyncConfig;
  syncStatus: SyncStatus;
  syncError: string | null;
  gistConflict: GistConflictInfo | null;
  storageStats: StorageStatsInfo;
  onUpdateSettings: (patch: Partial<PrinterSettings>) => void;
  onAddFilament: (name: string, pricePerKg: number, color: string) => void;
  onUpdateFilament: (id: string, patch: Partial<CatalogFilament>) => void;
  onRemoveFilament: (id: string) => void;
  onUpdateGistConfig: (patch: Partial<GistSyncConfig>) => void;
  onGistPush: (force?: boolean) => void;
  onGistPull: () => void;
  onGistFindExisting: () => void;
  onGistDisconnect: () => void;
  onGistResolveUseRemote: () => void;
  onNotify: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  filaments,
  gistConfig,
  syncStatus,
  syncError,
  gistConflict,
  storageStats,
  onUpdateSettings,
  onAddFilament,
  onUpdateFilament,
  onRemoveFilament,
  onUpdateGistConfig,
  onGistPush,
  onGistPull,
  onGistFindExisting,
  onGistDisconnect,
  onGistResolveUseRemote,
  onNotify,
}) => {
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newColor, setNewColor] = useState('#6366f1');

  const printerTotal = getPrinterTotalValue(settings);
  const amortPerHour = getAmortizationPerHour(settings);

  const handleAddCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    const price = Number(newPrice);
    if (!trimmed || !(price > 0)) {
      onNotify('Informe o nome e o preço/kg do filamento.', 'error');
      return;
    }
    onAddFilament(trimmed, price, newColor);
    setNewName('');
    setNewPrice('');
  };

  const setPaymentType = (paymentType: PaymentType) => {
    onUpdateSettings({ paymentType });
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition';

  return (
    <section
      id="panel-settings"
      role="tabpanel"
      aria-labelledby="tab-btn-settings"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* Configurações da Impressora e Custos Fixos */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Impressora &amp; Custos Operacionais
          </h3>
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
            Salvo automaticamente
          </span>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="set-printer-name" className="block text-xs font-semibold mb-1.5">
              Modelo da Impressora
            </label>
            <input
              id="set-printer-name"
              type="text"
              value={settings.printerName}
              onChange={(e) => onUpdateSettings({ printerName: e.target.value })}
              className={inputClass}
            />
          </div>

          {/* Forma de Pagamento */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Aquisição da Impressora
              </span>
              <div className="inline-flex rounded-xl bg-slate-200 dark:bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setPaymentType('cash')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                    settings.paymentType === 'cash'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  À Vista
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('installments')}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                    settings.paymentType === 'installments'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Parcelado
                </button>
              </div>
            </div>

            {settings.paymentType === 'cash' ? (
              <div>
                <label htmlFor="set-cash-price" className="block text-xs font-semibold mb-1">
                  Valor Pago À Vista (R$)
                </label>
                <input
                  id="set-cash-price"
                  type="number"
                  min={0}
                  step={10}
                  value={settings.cashPrice}
                  onChange={(e) =>
                    onUpdateSettings({ cashPrice: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="set-inst-count" className="block text-xs font-semibold mb-1">
                    Nº de Parcelas
                  </label>
                  <input
                    id="set-inst-count"
                    type="number"
                    min={1}
                    step={1}
                    value={settings.installmentsCount}
                    onChange={(e) =>
                      onUpdateSettings({
                        installmentsCount: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="set-inst-value" className="block text-xs font-semibold mb-1">
                    Valor da Parcela (R$)
                  </label>
                  <input
                    id="set-inst-value"
                    type="number"
                    min={0}
                    step={0.01}
                    value={settings.installmentValue}
                    onChange={(e) =>
                      onUpdateSettings({
                        installmentValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="set-inst-paid" className="block text-xs font-semibold mb-1">
                    Parcelas Já Pagas
                  </label>
                  <input
                    id="set-inst-paid"
                    type="number"
                    min={0}
                    step={1}
                    value={settings.installmentsPaid}
                    onChange={(e) =>
                      onUpdateSettings({
                        installmentsPaid: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-between text-xs pt-1 text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
              <span>Valor Total: {formatBRL(printerTotal)}</span>
              <span className="text-indigo-600 dark:text-indigo-400">
                Amortização: {formatBRL(amortPerHour)}/h
              </span>
            </div>
          </div>

          {/* Parâmetros Operacionais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-lifespan" className="block text-xs font-semibold mb-1.5">
                Vida Útil Estimada (horas)
              </label>
              <input
                id="set-lifespan"
                type="number"
                min={100}
                step={100}
                value={settings.lifespanHours}
                onChange={(e) =>
                  onUpdateSettings({
                    lifespanHours: Math.max(1, Number(e.target.value) || 3000),
                  })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="set-watts" className="block text-xs font-semibold mb-1.5">
                Consumo Médio (Watts)
              </label>
              <input
                id="set-watts"
                type="number"
                min={10}
                step={10}
                value={settings.watts}
                onChange={(e) =>
                  onUpdateSettings({ watts: Math.max(0, Number(e.target.value) || 0) })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="set-energy-price" className="block text-xs font-semibold mb-1.5">
                Tarifa de Energia (R$/kWh)
              </label>
              <input
                id="set-energy-price"
                type="number"
                min={0}
                step={0.01}
                value={settings.energyPrice}
                onChange={(e) =>
                  onUpdateSettings({
                    energyPrice: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="set-failure-rate" className="block text-xs font-semibold mb-1.5">
                Taxa de Falha Padrão (%)
              </label>
              <input
                id="set-failure-rate"
                type="number"
                min={0}
                step={1}
                value={settings.defaultFailureRate}
                onChange={(e) =>
                  onUpdateSettings({
                    defaultFailureRate: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="set-labor-rate" className="block text-xs font-semibold mb-1.5">
                Hora de Mão de Obra (R$/h)
              </label>
              <input
                id="set-labor-rate"
                type="number"
                min={0}
                step={1}
                value={settings.laborRate}
                onChange={(e) =>
                  onUpdateSettings({ laborRate: Math.max(0, Number(e.target.value) || 0) })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="set-maint-rate" className="block text-xs font-semibold mb-1.5">
                Manutenção Fixa (R$/h)
              </label>
              <input
                id="set-maint-rate"
                type="number"
                min={0}
                step={0.1}
                value={settings.maintenancePerHour}
                onChange={(e) =>
                  onUpdateSettings({
                    maintenancePerHour: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="set-default-marketplace"
                className="block text-xs font-semibold mb-1.5"
              >
                Taxa de Venda / Marketplace Padrão (%)
              </label>
              <input
                id="set-default-marketplace"
                type="number"
                min={0}
                max={90}
                step={0.5}
                value={settings.defaultMarketplaceFee}
                onChange={(e) =>
                  onUpdateSettings({
                    defaultMarketplaceFee: Math.max(
                      0,
                      Math.min(90, Number(e.target.value) || 0)
                    ),
                  })
                }
                className={`${inputClass} tabular-nums`}
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Aplicada automaticamente em novos projetos (0% para venda direta/Pix).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Catálogo de Filamentos */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Catálogo de Filamentos
          </h3>
          <span className="text-xs text-slate-500">Preço por kg (1000g)</span>
        </div>

        <div className="space-y-2.5">
          {filaments.map((f) => (
            <div key={f.id} className="flex items-center gap-2">
              <input
                type="color"
                value={f.color || '#6366f1'}
                onChange={(e) => onUpdateFilament(f.id, { color: e.target.value })}
                aria-label={`Cor do filamento ${f.name}`}
                className="w-8 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer shrink-0 p-0.5"
              />
              <input
                type="text"
                value={f.name}
                aria-label={`Nome do filamento ${f.name}`}
                onChange={(e) => onUpdateFilament(f.id, { name: e.target.value })}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="relative w-28 shrink-0">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  R$
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={f.pricePerKg}
                  aria-label={`Preço por kg de ${f.name}`}
                  onChange={(e) =>
                    onUpdateFilament(f.id, {
                      pricePerKg: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full pl-8 pr-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={() => onRemoveFilament(f.id)}
                title="Remover material"
                aria-label={`Remover material ${f.name}`}
                className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Adicionar Novo Material */}
        <form
          onSubmit={handleAddCatalog}
          className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
        >
          <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Adicionar Novo Material
          </span>
          <div className="flex gap-2">
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              aria-label="Cor do novo filamento"
              className="w-8 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer shrink-0 p-0.5"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex: PLA Silk Dourado"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <input
              type="number"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              placeholder="R$/kg"
              min={0}
              step={1}
              className="w-24 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              aria-label="Adicionar material ao catálogo"
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition cursor-pointer flex items-center justify-center shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Sincronização na Nuvem (GitHub Gist Privado) & IndexedDB */}
      <CloudSyncCard
        config={gistConfig}
        syncStatus={syncStatus}
        syncError={syncError}
        conflict={gistConflict}
        storageStats={storageStats}
        onUpdateConfig={onUpdateGistConfig}
        onPush={onGistPush}
        onPull={onGistPull}
        onFindExisting={onGistFindExisting}
        onDisconnect={onGistDisconnect}
        onResolveUseRemote={onGistResolveUseRemote}
      />
    </section>
  );
};
