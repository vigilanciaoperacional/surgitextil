import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  CheckCircle2,
  LogOut,
  Menu,
  Package,
  Shield,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { AuthView } from './components/views/AuthView';
import { ControleProducaoView } from './components/views/ControleProducaoView';
import { FuncionariosView } from './components/views/FuncionariosView';
import { HistoricoMovimentacoesView } from './components/views/HistoricoMovimentacoesView';
import { OrdensServicoView } from './components/views/OrdensServicoView';
import { ProdutosView } from './components/views/ProdutosView';
import { RelatoriosView } from './components/views/RelatoriosView';
import { UsuariosView } from './components/views/UsuariosView';
import type {
  AuthStatusResponse,
  Employee,
  MachineUnit,
  NavModule,
  Product,
  PublicAuthUser,
  SugirtextilDatabase,
  UserActionPermissions,
  UserRolePreset,
} from './types';
import { getRoleLabel } from './utils/authPresets';

interface NavItem {
  id: NavModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'controle', label: 'Controle de Produção', icon: Activity },
  { id: 'produtos', label: 'Cadastrar Produto', icon: Package },
  { id: 'funcionarios', label: 'Funcionários', icon: Users },
  { id: 'historico', label: 'Histórico de Movimentação', icon: ArrowRightLeft },
  { id: 'ordens', label: 'Ordens de Serviço', icon: Wrench },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  { id: 'usuarios', label: 'Usuários e Permissões', icon: Shield },
];

function BrandLogo() {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
        Surgitextil
      </span>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_eac08e1a.png"
      alt="Surgitextil"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className="h-9 w-auto object-contain"
    />
  );
}

export default function App() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicAuthUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState('');

  const [activeModule, setActiveModule] = useState<NavModule>('controle');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [db, setDb] = useState<SugirtextilDatabase | null>(null);
  const [authUsers, setAuthUsers] = useState<PublicAuthUser[]>([]);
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
        const meData = (await meRes.json()) as { user: PublicAuthUser };
        setCurrentUser(meData.user);
        setAuthStatus({ needsAdminSetup: false, envAdminConfigured: false });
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
    setMobileMenuOpen(false);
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
  const currentUserId = currentUser?.id;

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
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, canManageUsers, currentUserId]);

  useEffect(() => {
    if (currentUserId) {
      fetchState();
    }
  }, [currentUserId, fetchState]);

  const visibleNavItems = useMemo(() => {
    if (!currentUser) return [];
    const allowed = new Set(currentUser.allowedTabs);
    return NAV_ITEMS.filter((item) => {
      if (item.id === 'usuarios') {
        return currentUser.actions.canManageUsers && allowed.has('usuarios');
      }
      return allowed.has(item.id);
    });
  }, [currentUser]);

  useEffect(() => {
    if (visibleNavItems.length > 0 && !visibleNavItems.some((item) => item.id === activeModule)) {
      setActiveModule(visibleNavItems[0].id);
    }
  }, [visibleNavItems, activeModule]);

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
      setMobileMenuOpen(false);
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

  const currentNav = visibleNavItems.find((n) => n.id === activeModule) || visibleNavItems[0] || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200/90 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5">
          <button
            type="button"
            onClick={() => {
              if (visibleNavItems[0]) setActiveModule(visibleNavItems[0].id);
              setMobileMenuOpen(false);
            }}
            className="flex items-center text-left focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="Ir para tela inicial"
          >
            <BrandLogo />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Módulos do Sistema">
          <div className="px-3 pb-2 text-[11px] font-semibold text-slate-400">Operação</div>
          <ul className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-50 font-semibold text-blue-700'
                        : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-slate-200/80 px-5 py-4 text-xs text-slate-500">
          <div className="font-semibold text-slate-800">Planta Industrial</div>
          <div className="mt-0.5 text-slate-500">Gestão de Produção Têxtil</div>
          <div className="mt-2.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
            Desenvolvido por <span className="font-semibold text-slate-800">Almir</span>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir navegação"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">Surgitextil</span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-semibold text-slate-800">{currentUser.name}</div>
              <div className="text-[11px] text-slate-500">
                {getRoleLabel(currentUser.rolePreset)} · <span className="font-mono">{currentUser.username}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
              title="Encerrar sessão"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-8">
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
                  machines={db.machines}
                  logs={db.productionLogs}
                  permissions={currentUser.actions}
                  onCreateEmployee={handleCreateEmployee}
                  onUpdateEmployee={handleUpdateEmployee}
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
              {activeModule === 'relatorios' && <RelatoriosView db={db} />}
              {activeModule === 'usuarios' && currentUser.actions.canManageUsers && (
                <UsuariosView
                  users={authUsers}
                  currentUserId={currentUser.id}
                  onCreateUser={handleCreateAuthUser}
                  onUpdateUser={handleUpdateAuthUser}
                  onDeleteUser={handleDeleteAuthUser}
                />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-slate-200/80 bg-white/70 px-4 py-3 text-xs text-slate-500 sm:px-8 no-print">
          <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-1 sm:flex-row">
            <span>Surgitextil — Gestão de Produção Têxtil</span>
            <span>
              Desenvolvido por <strong className="font-semibold text-slate-800">Almir</strong>
            </span>
          </div>
        </footer>
      </div>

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
