import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  ClipboardList,
  Receipt,
  Settings,
} from 'lucide-react';
import type {
  ActiveTab,
  AppState,
  CatalogFilament,
  FinancialEntry,
  GistSyncConfig,
  PrinterSettings,
  Project,
  ProjectOrder,
  ProjectStatus,
  SlicerParseResult,
  SyncStatus,
  ToastItem,
} from './types';
import { getDefaultState } from './lib/defaults';
import {
  calculateDashboardSummary,
  formatBRL,
  getFinancialEntryUnitCost,
} from './lib/calculations';
import { compressThumbnailDataUrl } from './lib/imageUtils';
import {
  clearGistConfig,
  estimateStateSizeKB,
  exportStateAsJSON,
  loadGistConfig,
  loadState,
  loadStateAsync,
  loadTheme,
  parseImportedJSON,
  persistGistConfig,
  persistStateAsync,
  persistTheme,
} from './lib/storage';
import {
  findExistingCalculatorGist,
  pullStateFromGist,
  pushStateToGist,
} from './lib/gistSync';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import {
  CalculatorTab,
  type CalculatorFormState,
} from './components/CalculatorTab';
import type { SlicerImportState } from './components/SlicerDropzone';
import { ProjectsTab } from './components/ProjectsTab';
import { FinanceTab } from './components/FinanceTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { SettingsTab } from './components/SettingsTab';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastContainer } from './components/ToastContainer';

function createInitialForm(state: AppState): CalculatorFormState {
  const defaultFil = state.filaments[0] || {
    id: 'custom',
    name: 'PLA',
    pricePerKg: 110,
    color: '#6366f1',
  };
  const channels = state.settings.salesChannels ?? [];
  const defaultChannel =
    channels.find((c) => c.id === state.settings.defaultSalesChannelId) ?? channels[0];
  return {
    name: '',
    category: 'Impressão Pura / Decoração',
    qty: 1,
    status: 'Ideia',
    notes: '',
    thumbnailDataUrl: undefined,
    filaments: [
      {
        filamentId: defaultFil.id,
        name: defaultFil.name,
        pricePerKg: defaultFil.pricePerKg,
        grams: 50,
        color: defaultFil.color,
      },
    ],
    purgeGrams: 0,
    printHours: 2,
    printMinutes: 30,
    failureRate: state.settings.defaultFailureRate ?? 10,
    laborMinutes: 20,
    extras: [],
    marginPercent: 100,
    marketplaceFeePercent: defaultChannel?.feePercent ?? 0,
    marketplaceFixedFee: defaultChannel?.fixedFee ?? 0,
    taxPercent: state.settings.taxPercent ?? 0,
    finalPriceOverride: '',
  };
}

interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
}

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => loadState());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [form, setForm] = useState<CalculatorFormState>(() =>
    createInitialForm(loadState())
  );
  const [slicerImport, setSlicerImport] = useState<SlicerImportState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>(
    'localstorage'
  );
  const [gistConfig, setGistConfig] = useState<GistSyncConfig>(() => loadGistConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    const cfg = loadGistConfig();
    if (!cfg.token) return 'disconnected';
    return cfg.lastSyncedAt ? 'synced' : 'idle';
  });
  const [syncError, setSyncError] = useState<string | null>(null);
  const [gistConflict, setGistConflict] = useState<{
    remoteUpdatedAt: string;
    remoteState: AppState;
    gistUrl: string;
  } | null>(null);

  const hydratedRef = useRef(false);
  const skipNextAutoSyncRef = useRef(true);
  const stateRef = useRef(state);
  stateRef.current = state;
  const gistConfigRef = useRef(gistConfig);
  gistConfigRef.current = gistConfig;

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Aplicar tema na tag <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    persistTheme(theme);
  }, [theme]);

  // Hidratar estado completo do IndexedDB ao abrir o site
  useEffect(() => {
    let active = true;
    void loadStateAsync().then(({ state: loaded, backend }) => {
      if (!active) return;
      setStorageBackend(backend);
      skipNextAutoSyncRef.current = true;
      setState(loaded);
      hydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  // Persistir estado no IndexedDB (principal) + localStorage (fallback leve)
  useEffect(() => {
    if (!hydratedRef.current) return;
    const stamped: AppState = {
      ...state,
      updatedAt: new Date().toISOString(),
    };
    void persistStateAsync(stamped).then((ok) => {
      if (!ok) {
        notify('Erro ao salvar dados no navegador.', 'error');
      }
    });
  }, [state, notify]);

  // Persistir configuração local do Gist (nunca vai para o JSON exportado nem para o Gist)
  useEffect(() => {
    persistGistConfig(gistConfig);
  }, [gistConfig]);

  const storageStats = useMemo(() => {
    const sizes = estimateStateSizeKB(state);
    return {
      backend: storageBackend,
      ...sizes,
    };
  }, [state, storageBackend]);

  const handleGistPush = useCallback(
    async (force: boolean = false) => {
      const cfg = gistConfigRef.current;
      if (!cfg.token.trim()) {
        notify('Configure seu token do GitHub na aba Configurações.', 'info');
        setActiveTab('settings');
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const result = await pushStateToGist(cfg, stateRef.current, { force });
        if (result.status === 'conflict') {
          setSyncStatus('conflict');
          setGistConflict({
            remoteUpdatedAt: result.remoteUpdatedAt,
            remoteState: result.remoteState,
            gistUrl: result.gistUrl,
          });
          notify(
            'Existe uma versão mais recente na nuvem! Resolva o conflito em Configurações.',
            'info'
          );
          return;
        }
        setGistConflict(null);
        setSyncStatus('synced');
        setGistConfig((prev) => ({
          ...prev,
          gistId: result.gistId,
          gistUrl: result.gistUrl,
          lastSyncedAt: result.updatedAt,
          lastRemoteUpdatedAt: result.updatedAt,
        }));
        notify(
          result.created
            ? 'Gist privado criado e dados enviados para a nuvem!'
            : 'Dados sincronizados com o GitHub Gist privado!',
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao sincronizar com o GitHub.';
        setSyncStatus('error');
        setSyncError(msg);
        notify(msg, 'error');
      }
    },
    [notify]
  );

  const handleGistPull = useCallback(async () => {
    const cfg = gistConfigRef.current;
    if (!cfg.token.trim() || !cfg.gistId.trim()) {
      notify('Informe o token e o Gist ID (ou clique em Buscar Gist Existente).', 'error');
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const res = await pullStateFromGist(cfg);
      skipNextAutoSyncRef.current = true;
      setState(res.state);
      setEditingProjectId(null);
      setSlicerImport(null);
      setForm(createInitialForm(res.state));
      setGistConflict(null);
      setSyncStatus('synced');
      setGistConfig((prev) => ({
        ...prev,
        gistUrl: res.gistUrl,
        lastSyncedAt: new Date().toISOString(),
        lastRemoteUpdatedAt: res.updatedAt,
      }));
      notify('Dados restaurados da nuvem (GitHub Gist) com sucesso!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar dados do Gist.';
      setSyncStatus('error');
      setSyncError(msg);
      notify(msg, 'error');
    }
  }, [notify]);

  const handleGistFindExisting = useCallback(async () => {
    const cfg = gistConfigRef.current;
    if (!cfg.token.trim()) {
      notify('Cole seu token do GitHub primeiro.', 'error');
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const found = await findExistingCalculatorGist(cfg.token);
      if (!found) {
        setSyncStatus('idle');
        notify(
          'Nenhum Gist existente encontrado. Clique em "Criar Gist & Enviar" para criar o primeiro.',
          'info'
        );
        return;
      }
      setGistConfig((prev) => ({
        ...prev,
        gistId: found.gistId,
        gistUrl: found.gistUrl,
      }));
      setSyncStatus('idle');
      notify(
        'Gist privado encontrado! Clique em "Baixar da Nuvem" para trazer seus dados.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao buscar Gist no GitHub.';
      setSyncStatus('error');
      setSyncError(msg);
      notify(msg, 'error');
    }
  }, [notify]);

  const handleGistDisconnect = useCallback(() => {
    clearGistConfig();
    setGistConfig({ token: '', gistId: '', autoSync: false });
    setGistConflict(null);
    setSyncError(null);
    setSyncStatus('disconnected');
    notify('Sincronização com GitHub Gist desconectada deste navegador.', 'info');
  }, [notify]);

  const handleGistResolveUseRemote = useCallback(() => {
    if (!gistConflict) return;
    skipNextAutoSyncRef.current = true;
    setState(gistConflict.remoteState);
    setEditingProjectId(null);
    setSlicerImport(null);
    setForm(createInitialForm(gistConflict.remoteState));
    setGistConfig((prev) => ({
      ...prev,
      gistUrl: gistConflict.gistUrl,
      lastSyncedAt: new Date().toISOString(),
      lastRemoteUpdatedAt: gistConflict.remoteUpdatedAt,
    }));
    setGistConflict(null);
    setSyncStatus('synced');
    notify('Versão mais recente da nuvem aplicada!', 'success');
  }, [gistConflict, notify]);

  const handleHeaderSyncClick = useCallback(() => {
    if (!gistConfigRef.current.token.trim() || syncStatus === 'conflict') {
      setActiveTab('settings');
      window.setTimeout(() => {
        document
          .getElementById('cloud-sync-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    void handleGistPush(false);
  }, [handleGistPush, syncStatus]);

  // Auto-sync debounced (3s após alterações) quando ativado pelo usuário
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }
    if (!gistConfig.autoSync || !gistConfig.token.trim() || !gistConfig.gistId.trim()) {
      return;
    }
    if (syncStatus === 'conflict') return;

    const timer = window.setTimeout(() => {
      void handleGistPush(false);
    }, 3000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const dashboardSummary = useMemo(
    () => calculateDashboardSummary(state),
    [state]
  );

  const inventoryEntries = useMemo(
    () =>
      state.financialEntries.filter(
        (entry) => entry.type === 'payable' && entry.addToInventoryCatalog
      ),
    [state.financialEntries]
  );

  const pendingFinanceCount = useMemo(
    () => state.financialEntries.filter((entry) => entry.status === 'pending').length,
    [state.financialEntries]
  );

  const editingProject = useMemo(
    () =>
      editingProjectId
        ? state.projects.find((p) => p.id === editingProjectId) || null
        : null,
    [editingProjectId, state.projects]
  );

  const handleResetForm = useCallback(() => {
    setEditingProjectId(null);
    setSlicerImport(null);
    setForm(createInitialForm(state));
  }, [state]);

  const matchCatalogFilament = useCallback(
    (typeStr: string): CatalogFilament | undefined => {
      const norm = (typeStr || 'PLA').toUpperCase();
      return (
        state.filaments.find(
          (f) =>
            (f.type && f.type.toUpperCase() === norm) ||
            f.name.toUpperCase().includes(norm)
        ) || state.filaments[0]
      );
    },
    [state.filaments]
  );

  const handleSlicerImported = useCallback(
    (fileName: string, result: SlicerParseResult) => {
      setSlicerImport({ fileName, result });
      const totalMinutes = Math.round(result.totalSeconds / 60);
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      const mappedFilaments =
        result.filaments.length > 0
          ? result.filaments.map((f) => {
              const matched = matchCatalogFilament(f.type);
              return {
                filamentId: matched ? matched.id : 'custom',
                name: matched ? matched.name : f.type || 'PLA',
                pricePerKg: matched ? matched.pricePerKg : 110,
                grams: f.grams,
                color: f.color || matched?.color || '#6366f1',
              };
            })
          : [
              {
                filamentId: state.filaments[0]?.id || 'custom',
                name: state.filaments[0]?.name || 'PLA',
                pricePerKg: state.filaments[0]?.pricePerKg || 110,
                grams: result.totalGrams,
                color: state.filaments[0]?.color || '#6366f1',
              },
            ];

      setForm((prev) => {
        const cleanFileName = fileName
          .replace(/\.gcode\.3mf$/i, '')
          .replace(/\.(gcode|3mf|stl)$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();

        const techParts: string[] = [];
        if (result.nozzleDiameter) techParts.push(`Bico ${result.nozzleDiameter}`);
        if (result.layerHeight) techParts.push(`Camada ${result.layerHeight}`);
        if (result.wallLoops) techParts.push(`${result.wallLoops} paredes`);
        if (result.infillDensity) techParts.push(`Infill ${result.infillDensity}`);
        if (result.plateCount) techParts.push(`${result.plateCount} mesa(s)`);
        if (result.designer) techParts.push(`Autor: ${result.designer}`);

        const techLine = techParts.join(' • ');
        let nextNotes = prev.notes;
        if (techLine && !nextNotes.includes(techLine)) {
          nextNotes = nextNotes ? `${nextNotes}\n${techLine}` : techLine;
        }
        if (result.description) {
          const descSnippet = result.description.trim();
          if (descSnippet && !nextNotes.includes(descSnippet.slice(0, 60))) {
            nextNotes = nextNotes ? `${nextNotes}\n\n${descSnippet}` : descSnippet;
          }
        }

        return {
          ...prev,
          name: prev.name.trim() ? prev.name : result.modelTitle || cleanFileName,
          printHours: hours,
          printMinutes: minutes,
          filaments: mappedFilaments,
          purgeGrams: result.purgeGrams || 0,
          notes: nextNotes,
        };
      });

      if (result.thumbnailDataUrl) {
        void compressThumbnailDataUrl(result.thumbnailDataUrl, 220, 0.72).then(
          (compressed) => {
            if (compressed) {
              setForm((prev) => ({ ...prev, thumbnailDataUrl: compressed }));
            }
          }
        );
      }
    },
    [matchCatalogFilament, state.filaments]
  );

  const handleSaveProject = () => {
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      notify('Informe o nome do projeto antes de salvar.', 'error');
      document.getElementById('calc-name')?.focus();
      return;
    }

    const projectPayload = {
      name: trimmedName,
      category: form.category,
      qty: Math.max(1, Number(form.qty) || 1),
      status: form.status,
      notes: form.notes.trim(),
      thumbnailDataUrl: form.thumbnailDataUrl,
      filaments: form.filaments,
      purgeGrams: Math.max(0, Number(form.purgeGrams) || 0),
      printHours: Math.max(0, Number(form.printHours) || 0),
      printMinutes: Math.max(0, Number(form.printMinutes) || 0),
      failureRate: Math.max(0, Number(form.failureRate) || 0),
      laborMinutes: Math.max(0, Number(form.laborMinutes) || 0),
      extras: form.extras.filter((e) => e.name.trim() !== '' || e.value > 0),
      marginPercent: Math.max(0, Number(form.marginPercent) || 0),
      marketplaceFeePercent: Math.max(
        0,
        Math.min(90, Number(form.marketplaceFeePercent) || 0)
      ),
      marketplaceFixedFee: Math.max(0, Number(form.marketplaceFixedFee) || 0),
      taxPercent: Math.max(0, Math.min(50, Number(form.taxPercent) || 0)),
      finalPriceOverride:
        form.finalPriceOverride !== '' && Number(form.finalPriceOverride) > 0
          ? Number(form.finalPriceOverride)
          : null,
      slicerMeta: slicerImport
        ? {
            fileName: slicerImport.fileName,
            slicer: slicerImport.result.slicer,
            printer: slicerImport.result.printer,
            isEstimate: slicerImport.result.isEstimate,
            volumeCm3: slicerImport.result.volumeCm3,
            layerHeight: slicerImport.result.layerHeight,
            nozzleDiameter: slicerImport.result.nozzleDiameter,
            wallLoops: slicerImport.result.wallLoops,
            infillDensity: slicerImport.result.infillDensity,
            plateCount: slicerImport.result.plateCount,
            modelTitle: slicerImport.result.modelTitle,
            designer: slicerImport.result.designer,
            description: slicerImport.result.description,
          }
        : null,
    };

    if (editingProjectId) {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === editingProjectId ? { ...p, ...projectPayload } : p
        ),
      }));
      notify(`Projeto "${trimmedName}" atualizado!`, 'success');
    } else {
      const newProj: Project = {
        id: `proj_${Date.now()}`,
        ...projectPayload,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        projects: [newProj, ...prev.projects],
      }));
      notify(`Projeto "${trimmedName}" salvo como ${projectPayload.status}!`, 'success');
    }

    setEditingProjectId(null);
    setSlicerImport(null);
    setForm(createInitialForm(state));
  };

  const handleEditProject = (id: string) => {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj) return;
    setEditingProjectId(id);
    setSlicerImport(null);
    setForm({
      name: proj.name,
      category: proj.category,
      qty: proj.qty,
      status: proj.status,
      notes: proj.notes || '',
      thumbnailDataUrl: proj.thumbnailDataUrl,
      filaments:
        proj.filaments.length > 0
          ? proj.filaments.map((f) => ({ ...f }))
          : createInitialForm(state).filaments,
      purgeGrams: proj.purgeGrams || 0,
      printHours: proj.printHours || 0,
      printMinutes: proj.printMinutes || 0,
      failureRate: proj.failureRate ?? state.settings.defaultFailureRate,
      laborMinutes: proj.laborMinutes || 0,
      extras: proj.extras ? proj.extras.map((e) => ({ ...e })) : [],
      marginPercent: proj.marginPercent ?? 100,
      marketplaceFeePercent: proj.marketplaceFeePercent ?? 0,
      marketplaceFixedFee: proj.marketplaceFixedFee ?? 0,
      taxPercent: proj.taxPercent ?? 0,
      finalPriceOverride:
        proj.finalPriceOverride !== null && proj.finalPriceOverride !== undefined
          ? String(proj.finalPriceOverride)
          : '',
    });
    setActiveTab('calculator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeProjectStatus = (id: string, status: ProjectStatus) => {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj) return;
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === id ? { ...p, status } : p)),
    }));
    notify(`Status de "${proj.name}" alterado para ${status}.`, 'success');
  };

  const handleDuplicateProject = (id: string) => {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj) return;
    const clone: Project = {
      ...JSON.parse(JSON.stringify(proj)),
      id: `proj_${Date.now()}`,
      name: `${proj.name} (Cópia)`,
      status: 'Ideia',
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      projects: [clone, ...prev.projects],
    }));
    notify('Projeto duplicado como "Ideia".', 'info');
  };

  const handleRequestDeleteProject = (id: string) => {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj) return;
    setConfirmDialog({
      open: true,
      title: 'Excluir Projeto',
      message: `Tem certeza que deseja excluir "${proj.name}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          projects: prev.projects.filter((p) => p.id !== id),
        }));
        if (editingProjectId === id) {
          setEditingProjectId(null);
          setForm(createInitialForm(state));
        }
        setConfirmDialog((d) => ({ ...d, open: false }));
        notify('Projeto excluído.', 'info');
      },
    });
  };

  const handleSaveProjectOrder = (
    projectId: string,
    payload: Omit<ProjectOrder, 'id' | 'createdAt'>,
    convertingOrderId?: string
  ) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const currentOrders = p.orders || [];
        if (convertingOrderId) {
          return {
            ...p,
            orders: currentOrders.map((o) =>
              o.id === convertingOrderId ? { ...o, ...payload } : o
            ),
          };
        }
        const newOrder: ProjectOrder = {
          id: `ord_${Date.now()}`,
          ...payload,
          createdAt: new Date().toISOString(),
        };
        return {
          ...p,
          orders: [newOrder, ...currentOrders],
        };
      }),
    }));
    const msg =
      payload.status === 'Vendido'
        ? `Venda de ${payload.quantity}x registrada!`
        : payload.status === 'Perda / Falha'
          ? `Falha/perda (${payload.lossPercent ?? 100}%) contabilizada!`
          : `Produção de ${payload.quantity}x iniciada!`;
    notify(msg, payload.status === 'Perda / Falha' ? 'info' : 'success');
  };

  const handleDeleteProjectOrder = (projectId: string, orderId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, orders: (p.orders || []).filter((o) => o.id !== orderId) }
          : p
      ),
    }));
    notify('Execução removida do histórico.', 'info');
  };

  const handleUpdateProjectThumbnail = (projectId: string, thumbnailDataUrl: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, thumbnailDataUrl } : p
      ),
    }));
    notify('Miniatura do projeto salva!', 'success');
  };

  const handleSaveFinancialEntry = (
    payload: Omit<FinancialEntry, 'id' | 'createdAt'>,
    editingEntryId: string | null
  ) => {
    if (editingEntryId) {
      setState((prev) => ({
        ...prev,
        financialEntries: prev.financialEntries.map((e) =>
          e.id === editingEntryId ? { ...e, ...payload } : e
        ),
      }));
      notify(`Lançamento "${payload.description}" atualizado!`, 'success');
    } else {
      const created: FinancialEntry = {
        id: `fin_${Date.now()}`,
        ...payload,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        financialEntries: [created, ...prev.financialEntries],
      }));
      notify(
        payload.type === 'payable'
          ? `Conta a pagar "${payload.description}" adicionada!`
          : `Conta a receber "${payload.description}" adicionada!`,
        'success'
      );
    }
  };

  const handleToggleFinancialStatus = (id: string) => {
    const entry = state.financialEntries.find((e) => e.id === id);
    if (!entry) return;
    const nextStatus = entry.status === 'pending' ? 'settled' : 'pending';
    setState((prev) => ({
      ...prev,
      financialEntries: prev.financialEntries.map((e) =>
        e.id === id
          ? {
              ...e,
              status: nextStatus,
              settledAt:
                nextStatus === 'settled' ? new Date().toISOString().slice(0, 10) : null,
            }
          : e
      ),
    }));
    const label =
      nextStatus === 'settled'
        ? entry.type === 'payable'
          ? 'marcada como Paga'
          : 'marcada como Recebida'
        : 'reaberta como Pendente';
    notify(`"${entry.description}" ${label}.`, 'success');
  };

  const handleRequestDeleteFinancialEntry = (id: string) => {
    const entry = state.financialEntries.find((e) => e.id === id);
    if (!entry) return;
    setConfirmDialog({
      open: true,
      title: 'Excluir Lançamento',
      message: `Tem certeza que deseja excluir "${entry.description}" (${formatBRL(entry.totalAmount)})? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          financialEntries: prev.financialEntries.filter((e) => e.id !== id),
        }));
        setConfirmDialog((d) => ({ ...d, open: false }));
        notify('Lançamento financeiro excluído.', 'info');
      },
    });
  };

  const handleUseInventoryInCalculator = (entry: FinancialEntry) => {
    const unitCost = Number(getFinancialEntryUnitCost(entry).toFixed(2));
    setForm((prev) => ({
      ...prev,
      extras: [...prev.extras, { name: entry.description, value: unitCost }],
    }));
    setActiveTab('calculator');
    notify(
      `"${entry.description}" (${formatBRL(unitCost)}/un) adicionado à Calculadora!`,
      'success'
    );
  };

  const handleUpdateSettings = (patch: Partial<PrinterSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleAddFilament = (name: string, pricePerKg: number, color: string) => {
    const newFil: CatalogFilament = {
      id: `fil_${Date.now()}`,
      name,
      type: name.split(/\s+/)[0]?.toUpperCase() || 'PLA',
      color,
      pricePerKg,
    };
    setState((prev) => ({
      ...prev,
      filaments: [...prev.filaments, newFil],
    }));
    notify(`Filamento "${name}" adicionado ao catálogo.`, 'success');
  };

  const handleUpdateFilament = (id: string, patch: Partial<CatalogFilament>) => {
    setState((prev) => ({
      ...prev,
      filaments: prev.filaments.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const handleRemoveFilament = (id: string) => {
    if (state.filaments.length <= 1) {
      notify('Mantenha pelo menos um filamento no catálogo.', 'info');
      return;
    }
    setState((prev) => ({
      ...prev,
      filaments: prev.filaments.filter((f) => f.id !== id),
    }));
    notify('Material removido do catálogo.', 'info');
  };

  const handleExportJSON = () => {
    exportStateAsJSON(state);
    notify('Backup JSON exportado!', 'success');
  };

  const handleImportJSON = async (file: File) => {
    try {
      const imported = await parseImportedJSON(file);
      setState(imported);
      setEditingProjectId(null);
      setSlicerImport(null);
      setForm(createInitialForm(imported));
      notify('Dados importados com sucesso!', 'success');
    } catch {
      notify('Arquivo JSON inválido ou incompatível.', 'error');
    }
  };

  const handleRequestReset = () => {
    setConfirmDialog({
      open: true,
      title: 'Restaurar Dados de Exemplo',
      message:
        'Isso substituirá suas configurações e projetos atuais pelos dados iniciais de exemplo. Exporte um backup JSON antes se não quiser perder nada.',
      confirmLabel: 'Restaurar',
      onConfirm: () => {
        const defaults = getDefaultState();
        setState(defaults);
        setEditingProjectId(null);
        setSlicerImport(null);
        setForm(createInitialForm(defaults));
        setConfirmDialog((d) => ({ ...d, open: false }));
        notify('Dados de exemplo restaurados.', 'info');
      },
    });
  };

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'calculator',
      label: 'Calculadora / Simulador',
      icon: <Calculator className="w-4 h-4" />,
    },
    {
      id: 'projects',
      label: 'Meus Projetos',
      icon: <ClipboardList className="w-4 h-4" />,
      badge: state.projects.length,
    },
    {
      id: 'finance',
      label: 'Gestão Financeira',
      icon: <Receipt className="w-4 h-4" />,
      badge: pendingFinanceCount > 0 ? pendingFinanceCount : undefined,
    },
    {
      id: 'analytics',
      label: 'Análises & ROI',
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: 'Configurações & Filamentos',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        printerName={state.settings.printerName}
        theme={theme}
        syncStatus={syncStatus}
        onSyncButtonClick={handleHeaderSyncClick}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onExportJSON={handleExportJSON}
        onImportJSON={(file) => void handleImportJSON(file)}
        onRequestReset={handleRequestReset}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <Dashboard summary={dashboardSummary} settings={state.settings} />

        {/* Navegação por Abas */}
        <nav
          className="flex flex-wrap gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3"
          role="tablist"
          aria-label="Seções do aplicativo"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-btn-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 border-indigo-600 dark:border-indigo-500 text-white shadow-md shadow-indigo-500/25 hover:bg-indigo-700'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 text-xs rounded-full tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Conteúdo da Aba Ativa */}
        {activeTab === 'calculator' && (
          <CalculatorTab
            form={form}
            editingProjectName={editingProject?.name ?? null}
            catalogFilaments={state.filaments}
            inventoryEntries={inventoryEntries}
            settings={state.settings}
            slicerImport={slicerImport}
            onChangeForm={setForm}
            onSlicerImported={handleSlicerImported}
            onClearSlicer={() => setSlicerImport(null)}
            onSaveProject={handleSaveProject}
            onResetForm={handleResetForm}
            onNotify={notify}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsTab
            projects={state.projects}
            settings={state.settings}
            onChangeStatus={handleChangeProjectStatus}
            onEdit={handleEditProject}
            onDuplicate={handleDuplicateProject}
            onDelete={handleRequestDeleteProject}
            onSaveProjectOrder={handleSaveProjectOrder}
            onDeleteProjectOrder={handleDeleteProjectOrder}
            onUpdateProjectThumbnail={handleUpdateProjectThumbnail}
            onNotify={notify}
          />
        )}

        {activeTab === 'finance' && (
          <FinanceTab
            entries={state.financialEntries}
            dashboardSummary={dashboardSummary}
            onSaveEntry={handleSaveFinancialEntry}
            onToggleStatus={handleToggleFinancialStatus}
            onDeleteEntry={handleRequestDeleteFinancialEntry}
            onUseInCalculator={handleUseInventoryInCalculator}
            onNotify={notify}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab projects={state.projects} settings={state.settings} />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            settings={state.settings}
            filaments={state.filaments}
            gistConfig={gistConfig}
            syncStatus={syncStatus}
            syncError={syncError}
            gistConflict={
              gistConflict
                ? {
                    remoteUpdatedAt: gistConflict.remoteUpdatedAt,
                    gistUrl: gistConflict.gistUrl,
                  }
                : null
            }
            storageStats={storageStats}
            onUpdateSettings={handleUpdateSettings}
            onAddFilament={handleAddFilament}
            onUpdateFilament={handleUpdateFilament}
            onRemoveFilament={handleRemoveFilament}
            onUpdateGistConfig={(patch) => {
              setGistConfig((prev) => {
                const next = { ...prev, ...patch };
                if (!next.token.trim()) setSyncStatus('disconnected');
                else if (syncStatus === 'disconnected') setSyncStatus('idle');
                return next;
              });
              setSyncError(null);
            }}
            onGistPush={(force) => void handleGistPush(force)}
            onGistPull={() => void handleGistPull()}
            onGistFindExisting={() => void handleGistFindExisting()}
            onGistDisconnect={handleGistDisconnect}
            onGistResolveUseRemote={handleGistResolveUseRemote}
            onNotify={notify}
          />
        )}
      </main>

      <ConfirmModal
        open={confirmDialog.open}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog((d) => ({ ...d, open: false }))}
      />

      <ToastContainer toasts={toasts} />
    </div>
  );
};

export default App;
