import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Factory,
  Package,
  Shield,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { TopNavBar, type TopNavItem, type TopNavSubItem } from './components/TopNavBar';
import { AuditoriaView } from './components/views/AuditoriaView';
import { AuthView } from './components/views/AuthView';
import { ControleProducaoView } from './components/views/ControleProducaoView';
import { FuncionariosView } from './components/views/FuncionariosView';
import { HistoricoMovimentacoesView } from './components/views/HistoricoMovimentacoesView';
import { OrdensServicoView } from './components/views/OrdensServicoView';
import { ProducaoEquipeView } from './components/views/ProducaoEquipeView';
import { ProdutosView } from './components/views/ProdutosView';
import { RelatoriosView } from './components/views/RelatoriosView';
import { UsuariosView } from './components/views/UsuariosView';
import type {
  AuditLogEntry,
  AuthStatusResponse,
  Employee,
  EmployeeWarningType,
  MachineUnit,
  NavModule,
  Product,
  PublicAuthUser,
  SugirtextilDatabase,
  UserActionPermissions,
  UserRolePreset,
} from './types';

const NAV_ITEMS: TopNavItem[] = [
  { id: 'controle', label: 'Produção', icon: Activity, group: 'Operação' },
  { id: 'ordens', label: 'Ordens de Serviço', icon: Wrench, group: 'Operação' },
  { id: 'historico', label: 'Movimentações', icon: ArrowRightLeft, group: 'Operação' },
  { id: 'produtos', label: 'Produtos', icon: Package, group: 'Cadastros' },
  { id: 'funcionarios', label: 'Funcionários', icon: Users, group: 'Cadastros' },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3, group: 'Gestão' },
  { id: 'auditoria', label: 'Auditoria', icon: ClipboardList, group: 'Gestão' },
];

export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicAuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authDisabled, setAuthDisabled] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState('');

  const [activeModule, setActiveModule] = useState<NavModule>('controle');
  const [db, setDb] = useState<SugirtextilDatabase | null>(null);
  const [authUsers, setAuthUsers] = useState<PublicAuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadAuthStatus = useCallback(async () => {
    setAuthChecking(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/status', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) throw new Error('Falha ao verificar status de autenticação.');
      const data = (await res.json()) as AuthStatusResponse;
      setAuthStatus(data);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro de conexão com o servidor.');
    } finally {
      setAuthChecking(false);
    }
  }, []);

  const restoreAuthSession = useCallback(async () => {
    setAuthChecking(true);
    setAuthError('');
    try {
      const meRes = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (meRes.ok) {
        const meData = (await meRes.json()) as { user: PublicAuthUser; authDisabled?: boolean };
        const isDisabled = Boolean(meData.authDisabled);
        setCurrentUser(meData.user);
        setAuthDisabled(isDisabled);
        setAuthStatus({ needsAdminSetup: false, envAdminConfigured: false, authDisabled: isDisabled });
        return;
      }
      const statusRes = await fetch('/api/auth/status', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!statusRes.ok) throw new Error('Falha ao verificar status de autenticação.');
      const statusData = (await statusRes.json()) as AuthStatusResponse;
      setCurrentUser(null);
      setAuthToken(null);
      setAuthStatus(statusData);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro de conexão com o servidor.');
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    restoreAuthSession();
  }, [restoreAuthSession]);

  const handleSessionExpired = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setDb(null);
    setAuthUsers([]);
    setAuditLogs([]);
    setAuditError('');
    loadAuthStatus();
    showToast('Sessão expirada. Faça login novamente.');
  }, [loadAuthStatus, showToast]);

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (authToken) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {
        ...options,
        credentials: 'include',
        headers,
      });
      if (res.status === 401) {
        handleSessionExpired();
        throw new Error('Sessão expirada. Faça login novamente.');
      }
      return res;
    },
    [authToken, handleSessionExpired]
  );

  const canManageUsers = Boolean(currentUser?.actions.canManageUsers);
  const canViewAudit = Boolean(currentUser?.allowedTabs.includes('auditoria'));
  const currentUserId = currentUser?.id;

  const fetchAuditLogs = useCallback(async () => {
    if (!currentUserId || !canViewAudit) {
      setAuditLogs([]);
      setAuditError('');
      return;
    }
    setAuditLoading(true);
    setAuditError('');
    try {
      const res = await apiFetch('/api/audit');
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Falha ao carregar os registros de auditoria.');
      }
      const data = (await res.json()) as { auditLogs: AuditLogEntry[] };
      setAuditLogs(data.auditLogs || []);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Erro ao carregar a auditoria.');
    } finally {
      setAuditLoading(false);
    }
  }, [apiFetch, canViewAudit, currentUserId]);

  const fetchState = useCallback(async () => {
    if (!currentUserId) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiFetch('/api/state');
      if (!res.ok) throw new Error('Falha ao carregar os dados de produção.');
      const data = (await res.json()) as SugirtextilDatabase;
      setDb(data);

      if (canManageUsers) {
        const usersRes = await apiFetch('/api/users');
        if (usersRes.ok) {
          const usersData = (await usersRes.json()) as { users: PublicAuthUser[] };
          setAuthUsers(usersData.users || []);
        }
      } else {
        setAuthUsers([]);
      }

      if (canViewAudit) {
        void fetchAuditLogs();
      } else {
        setAuditLogs([]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canManageUsers, canViewAudit, currentUserId, fetchAuditLogs]);

  useEffect(() => {
    if (currentUserId) {
      fetchState();
    }
  }, [currentUserId, fetchState]);

  useEffect(() => {
    if (currentUserId && canViewAudit && activeModule === 'auditoria') {
      void fetchAuditLogs();
    }
  }, [activeModule, canViewAudit, currentUserId, fetchAuditLogs]);

  const visibleNavItems = useMemo(() => {
    if (!currentUser) return [];
    const allowed = new Set(currentUser.allowedTabs);

    return NAV_ITEMS.reduce<TopNavItem[]>((acc, item) => {
      if (item.id === 'funcionarios') {
        const children: TopNavSubItem[] = [];
        if (allowed.has('funcionarios')) {
          children.push({
            id: 'funcionarios',
            label: 'Colaboradores',
            description: 'Cadastro, foto, lado de atuação e advertências',
            icon: UserCheck,
          });
        }
        if (allowed.has('producao-equipe') || allowed.has('funcionarios')) {
          children.push({
            id: 'producao-equipe',
            label: 'Produção por Equipe',
            description: 'Equipes nas máquinas e metas ajustadas',
            icon: Factory,
          });
        }
        if (canManageUsers && allowed.has('usuarios')) {
          children.push({
            id: 'usuarios',
            label: 'Usuários e Permissões',
            description: 'Contas de acesso e permissões por perfil',
            icon: Shield,
          });
        }
        if (children.length > 0) {
          acc.push({ ...item, children });
        }
        return acc;
      }

      if (allowed.has(item.id)) {
        acc.push(item);
      }
      return acc;
    }, []);
  }, [currentUser, canManageUsers]);

  const isModuleAllowed = useCallback(
    (mod: NavModule) =>
      visibleNavItems.some(
        (item) => item.id === mod || Boolean(item.children?.some((child) => child.id === mod))
      ),
    [visibleNavItems]
  );

  useEffect(() => {
    if (visibleNavItems.length > 0 && !isModuleAllowed(activeModule)) {
      const firstItem = visibleNavItems[0];
      setActiveModule(firstItem.children?.[0]?.id || firstItem.id);
    }
  }, [visibleNavItems, activeModule, isModuleAllowed]);

  const handleAuthenticated = (token: string, user: PublicAuthUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setAuthStatus({ needsAdminSetup: false, envAdminConfigured: authStatus?.envAdminConfigured ?? false });
    const firstAllowed = NAV_ITEMS.find((item) => user.allowedTabs.includes(item.id))?.id || 'controle';
    setActiveModule(firstAllowed);
    showToast(`Bem-vindo(a), ${user.name}!`);
  };

  const handleLogout = async () => {
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
    } catch {
      // Limpa sessão local mesmo se a requisição de logout falhar
    } finally {
      setAuthToken(null);
      setCurrentUser(null);
      setDb(null);
      setAuthUsers([]);
      setAuditLogs([]);
      setAuditError('');
      loadAuthStatus();
    }
  };

  const apiMutate = async (
    url: string,
    method: string,
    body?: unknown,
    successMsg?: string | ((nextDb: SugirtextilDatabase) => string)
  ) => {
    const res = await apiFetch(url, {
      method,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Operação não pôde ser concluída.');
    }
    const nextDb = data as SugirtextilDatabase;
    setDb(nextDb);
    if (canViewAudit) {
      void fetchAuditLogs();
    }
    const resolvedMsg = typeof successMsg === 'function' ? successMsg(nextDb) : successMsg;
    if (resolvedMsg) showToast(resolvedMsg);
  };

  const handleUpdateMachine = async (machineId: string, payload: Partial<MachineUnit>) => {
    const isStatusOnly =
      payload.status !== undefined && payload.materialName === undefined && payload.coladores === undefined;
    const prevWasMaint = db?.machines.find((m) => m.id === machineId)?.status === 'Manutenção';
    await apiMutate(`/api/machines/${machineId}`, 'PUT', payload, (nextDb) => {
      const updated = nextDb.machines.find((m) => m.id === machineId);
      if (payload.status === 'Manutenção' && updated?.activeOsNumber) {
        return `Máquina em Manutenção · ${updated.activeOsNumber} gerada.`;
      }
      if (prevWasMaint && payload.status && payload.status !== 'Manutenção') {
        return payload.status === 'Em Operação'
          ? 'Máquina em Operação · OS de manutenção encerrada.'
          : 'Máquina marcada como Parada · OS de manutenção encerrada.';
      }
      return isStatusOnly
        ? payload.status === 'Manutenção'
          ? 'Máquina colocada em Manutenção.'
          : payload.status === 'Parada'
          ? 'Máquina marcada como Parada.'
          : 'Máquina colocada em Operação.'
        : 'Configuração da máquina atualizada.';
    });
  };

  const handleProduceMachine = async (
    machineId: string,
    payload: {
      quantity: number;
      lotCode: string;
      date?: string;
      notes?: string;
      productId?: string;
      materialName?: string;
      unitLabel?: string;
      dailyGoal?: number;
    }
  ) => {
    await apiMutate(`/api/machines/${machineId}/produce`, 'POST', payload, 'Apontamento registrado na máquina.');
  };

  const handleSaveMachine = async (machineId: string, date: string) => {
    try {
      await apiMutate(`/api/machines/${machineId}/save`, 'POST', { date }, 'Fechamento diário da máquina salvo.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível salvar o fechamento da máquina.');
    }
  };

  const handleSaveAllMachines = async (date: string) => {
    try {
      await apiMutate(
        '/api/machines/save-all',
        'POST',
        { date },
        'Fechamento diário salvo para todas as máquinas pendentes.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não há produção pendente para salvar.');
    }
  };

  const handleResetMachinesDaily = async (machineIds: string[], promptDate: string) => {
    try {
      await apiMutate(
        '/api/machines/reset-daily',
        'POST',
        { machineIds, promptDate },
        machineIds.length > 0
          ? `Produção salva e zerada em ${machineIds.length} máquina(s).`
          : 'Produção das máquinas mantida para hoje.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível zerar as máquinas.');
    }
  };

  const handleResetSingleMachine = async (machineId: string, date: string) => {
    try {
      await apiMutate(
        `/api/machines/${machineId}/reset`,
        'POST',
        { date },
        'Fechamento garantido e produção da máquina zerada para 0.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível zerar a máquina.');
    }
  };

  const handleMaintenanceReallocate = async (
    machineId: string,
    payload: { reason: string; targetMachineId: string }
  ) => {
    await apiMutate(`/api/machines/${machineId}/maintenance-reallocate`, 'POST', payload, (nextDb) => {
      const updated = nextDb.machines.find((m) => m.id === machineId);
      return updated?.activeOsNumber
        ? `${updated.activeOsNumber} gerada e equipe remanejada para a máquina livre.`
        : 'Manutenção registrada e equipe remanejada para a máquina livre.';
    });
  };

  const handleReturnTeam = async (machineId: string, returnTeam: boolean) => {
    await apiMutate(
      `/api/machines/${machineId}/return-team`,
      'POST',
      { returnTeam },
      returnTeam
        ? 'Máquina em operação, equipe retornada e OS encerrada.'
        : 'Máquina liberada como Parada e OS encerrada.'
    );
  };

  const handleCreateEmployee = async (payload: Partial<Employee>) => {
    await apiMutate('/api/employees', 'POST', payload, 'Funcionário cadastrado.');
  };

  const handleUpdateEmployee = async (id: string, payload: Partial<Employee>) => {
    await apiMutate(`/api/employees/${id}`, 'PUT', payload, 'Dados do funcionário atualizados.');
  };

  const handleCreateWarning = async (
    employeeId: string,
    payload: { type: EmployeeWarningType; date: string; reason: string }
  ) => {
    await apiMutate(`/api/employees/${employeeId}/warnings`, 'POST', payload, 'Advertência registrada no prontuário.');
  };

  const handleDeleteWarning = async (employeeId: string, warningId: string) => {
    await apiMutate(
      `/api/employees/${employeeId}/warnings/${warningId}`,
      'DELETE',
      undefined,
      'Advertência removida do prontuário.'
    );
  };

  const handleSaveProduct = async (payload: Partial<Product>, editId?: string) => {
    if (editId) {
      await apiMutate(`/api/products/${editId}`, 'PUT', payload, 'Produto atualizado.');
    } else {
      await apiMutate('/api/products', 'POST', payload, 'Produto cadastrado.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiMutate(`/api/products/${id}`, 'DELETE', undefined, 'Produto removido do catálogo.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível excluir o produto.');
    }
  };

  const handleCreateAuthUser = async (payload: {
    name: string;
    username: string;
    password: string;
    rolePreset: UserRolePreset;
    allowedTabs: NavModule[];
    actions: UserActionPermissions;
  }) => {
    const res = await apiFetch('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao cadastrar login.');
    }
    setAuthUsers(data.users || []);
    if (canViewAudit) void fetchAuditLogs();
    showToast('Novo login cadastrado com sucesso.');
  };

  const handleUpdateAuthUser = async (
    id: string,
    payload: {
      name: string;
      password?: string;
      rolePreset: UserRolePreset;
      allowedTabs: NavModule[];
      actions: UserActionPermissions;
      active: boolean;
    }
  ) => {
    const res = await apiFetch(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao atualizar permissões.');
    }
    setAuthUsers(data.users || []);
    if (data.currentUser) {
      setCurrentUser(data.currentUser);
    }
    if (canViewAudit) void fetchAuditLogs();
    showToast('Permissões do login atualizadas.');
  };

  const handleDeleteAuthUser = async (id: string) => {
    try {
      const res = await apiFetch(`/api/users/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao excluir login.');
      }
      setAuthUsers(data.users || []);
      if (canViewAudit) void fetchAuditLogs();
      showToast('Login removido do sistema.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível excluir o login.');
    }
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 text-center">
          <div className="mx-auto h-5 w-32 animate-pulse rounded bg-slate-200" />
          <p className="mt-3 text-xs text-slate-500">Verificando acesso...</p>
        </div>
      </div>
    );
  }

  if (authError || !authStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-lg border border-red-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-red-700">{authError || 'Não foi possível conectar ao servidor.'}</p>
          <button
            type="button"
            onClick={restoreAuthSession}
            className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthView authStatus={authStatus} onAuthenticated={handleAuthenticated} />
        {toast && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}
      </>
    );
  }

  const activeParentNav =
    visibleNavItems.find(
      (n) => n.id === activeModule || Boolean(n.children?.some((c) => c.id === activeModule))
    ) ||
    visibleNavItems[0] ||
    NAV_ITEMS[0];
  const activeSubNav = activeParentNav.children?.find((c) => c.id === activeModule) || null;

  const handleApplySimulation = async () => {
    await apiMutate(
      '/api/simulation/apply',
      'POST',
      {},
      'Simulação completa (01/11 a 13/12 · 20 máquinas × 4 postos) carregada.'
    );
  };

  const handleRestoreSimulation = async (mode: 'restore' | 'clear') => {
    await apiMutate(
      '/api/simulation/restore',
      'POST',
      { mode },
      mode === 'restore'
        ? 'Dados anteriores restaurados com sucesso.'
        : 'Dados simulados limpos.'
    );
  };

  const canManageSimulation = Boolean(
    currentUser.actions.canSaveAndReset || currentUser.actions.canOperateMachines
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <TopNavBar
        items={visibleNavItems}
        activeModule={activeModule}
        currentUser={currentUser}
        hideLogout={authDisabled}
        onSelectModule={setActiveModule}
        onLogout={handleLogout}
      />

      <div className="border-b border-slate-200/70 bg-white/70 no-print">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
            <span className="text-slate-400 whitespace-nowrap">Surgitextil</span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            {activeSubNav ? (
              <>
                <span className="text-slate-500 whitespace-nowrap">{activeParentNav.label}</span>
                <span className="text-slate-300" aria-hidden="true">
                  /
                </span>
                <h1 className="truncate font-display font-semibold text-slate-900">
                  {activeSubNav.label}
                </h1>
              </>
            ) : (
              <h1 className="truncate font-display font-semibold text-slate-900">
                {activeParentNav.label}
              </h1>
            )}
          </div>
          <span className="hidden text-xs text-slate-500 sm:inline whitespace-nowrap">
            Planta Industrial · Gestão de Produção Têxtil
          </span>
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white p-5" />
                ))}
              </div>
              <div className="h-80 animate-pulse rounded-lg border border-slate-200 bg-white" />
            </div>
          ) : loadError || !db ? (
            <div className="rounded-lg border border-red-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-red-700">{loadError || 'Erro ao carregar o sistema.'}</p>
              <button
                type="button"
                onClick={fetchState}
                className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <>
              {activeModule === 'controle' && (
                <ControleProducaoView
                  machines={db.machines}
                  employees={db.employees}
                  products={db.products || []}
                  logs={db.productionLogs}
                  dailyClosures={db.dailyClosures || []}
                  maintenanceOrders={db.maintenanceOrders || []}
                  lastResetPromptDate={db.lastResetPromptDate}
                  permissions={currentUser.actions}
                  onUpdateMachine={handleUpdateMachine}
                  onProduceMachine={handleProduceMachine}
                  onSaveMachine={handleSaveMachine}
                  onSaveAllMachines={handleSaveAllMachines}
                  onResetMachinesDaily={handleResetMachinesDaily}
                  onResetSingleMachine={handleResetSingleMachine}
                  onMaintenanceReallocate={handleMaintenanceReallocate}
                  onReturnTeam={handleReturnTeam}
                />
              )}
              {activeModule === 'produtos' && (
                <ProdutosView
                  products={db.products || []}
                  machines={db.machines}
                  permissions={currentUser.actions}
                  onSaveProduct={handleSaveProduct}
                  onDeleteProduct={handleDeleteProduct}
                />
              )}
              {activeModule === 'funcionarios' && (
                <FuncionariosView
                  employees={db.employees}
                  employeeWarnings={db.employeeWarnings || []}
                  machines={db.machines}
                  logs={db.productionLogs}
                  permissions={currentUser.actions}
                  onCreateEmployee={handleCreateEmployee}
                  onUpdateEmployee={handleUpdateEmployee}
                  onCreateWarning={handleCreateWarning}
                  onDeleteWarning={handleDeleteWarning}
                />
              )}
              {activeModule === 'producao-equipe' && (
                <ProducaoEquipeView
                  machines={db.machines}
                  employees={db.employees}
                />
              )}
              {activeModule === 'usuarios' && canManageUsers && (
                <UsuariosView
                  users={authUsers}
                  currentUserId={currentUser.id}
                  onCreateUser={handleCreateAuthUser}
                  onUpdateUser={handleUpdateAuthUser}
                  onDeleteUser={handleDeleteAuthUser}
                />
              )}
              {activeModule === 'historico' && (
                <HistoricoMovimentacoesView
                  teamMovements={db.teamMovements || []}
                  employees={db.employees}
                />
              )}
              {activeModule === 'ordens' && (
                <OrdensServicoView
                  maintenanceOrders={db.maintenanceOrders || []}
                  machines={db.machines}
                />
              )}
              {activeModule === 'relatorios' && (
                <RelatoriosView
                  db={db}
                  canManageSimulation={canManageSimulation}
                  onApplySimulation={handleApplySimulation}
                  onRestoreSimulation={handleRestoreSimulation}
                />
              )}
              {activeModule === 'auditoria' && canViewAudit && (
                <AuditoriaView
                  auditLogs={auditLogs}
                  loading={auditLoading}
                  error={auditError}
                  onRefresh={fetchAuditLogs}
                />
              )}
            </>
          )}
        </main>

      <footer className="border-t border-slate-200/80 bg-white/70 px-4 py-3 text-xs text-slate-500 sm:px-6 lg:px-8 no-print">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-1 sm:flex-row">
          <span>Surgitextil — Gestão de Produção Têxtil</span>
          <span>
            Desenvolvido por <strong className="font-semibold text-slate-800">Almir</strong>
          </span>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
