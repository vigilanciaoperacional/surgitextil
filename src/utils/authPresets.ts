import type { NavModule, UserActionPermissions, UserRolePreset } from '../types';

export interface AppTabDefinition {
  id: NavModule;
  label: string;
  description: string;
}

export const APP_TABS: AppTabDefinition[] = [
  { id: 'controle', label: 'Controle de Produção', description: 'Painel das 20 máquinas, apontamento e fechamento' },
  { id: 'produtos', label: 'Cadastrar Produto', description: 'Catálogo de produtos, metas padrão e unidades' },
  { id: 'funcionarios', label: 'Funcionários', description: 'Cadastro de colaboradores e setores' },
  { id: 'producao-equipe', label: 'Produção por Equipe', description: 'Equipes escaladas, produção por máquina e metas ajustadas' },
  { id: 'historico', label: 'Histórico de Movimentação', description: 'Trocas de equipe entre máquinas' },
  { id: 'ordens', label: 'Ordens de Serviço', description: 'OS de manutenção abertas e concluídas' },
  { id: 'relatorios', label: 'Relatórios', description: 'Consolidado mensal e exportação' },
  { id: 'auditoria', label: 'Auditoria', description: 'Registro detalhado de quem alterou o quê no sistema' },
  { id: 'usuarios', label: 'Usuários e Permissões', description: 'Criar logins, prioridades e acessos' },
];

export interface ActionPermissionDefinition {
  key: keyof UserActionPermissions;
  label: string;
  description: string;
}

export const ACTION_PERMISSIONS: ActionPermissionDefinition[] = [
  {
    key: 'canProduce',
    label: 'Apontar produção',
    description: 'Registrar quantidades produzidas e lotes nas máquinas',
  },
  {
    key: 'canOperateMachines',
    label: 'Operar máquinas e manutenção',
    description: 'Iniciar operação, configurar equipe/produto, parar ou abrir manutenção',
  },
  {
    key: 'canSaveAndReset',
    label: 'Salvar fechamento e zerar produção',
    description: 'Gravar fechamentos diários e zerar contadores das máquinas',
  },
  {
    key: 'canManageCatalogs',
    label: 'Cadastrar e editar Produtos / Funcionários',
    description: 'Criar e atualizar registros de produtos e colaboradores',
  },
  {
    key: 'canManageWarnings',
    label: 'Registrar advertências em funcionários',
    description: 'Aplicar e acompanhar advertências (verbal, escrita ou suspensão)',
  },
  {
    key: 'canDeleteRecords',
    label: 'Excluir registros',
    description: 'Remover produtos, advertências ou lançamentos do catálogo',
  },
  {
    key: 'canManageUsers',
    label: 'Gerenciar logins e prioridades',
    description: 'Cadastrar usuários, definir prioridades e editar permissões',
  },
];

export interface RolePresetDefinition {
  id: Exclude<UserRolePreset, 'personalizado'>;
  label: string;
  priorityOrder: number;
  summary: string;
  allowedTabs: NavModule[];
  actions: UserActionPermissions;
}

export const ROLE_PRESETS: RolePresetDefinition[] = [
  {
    id: 'admin',
    label: 'Administrador',
    priorityOrder: 1,
    summary: 'Prioridade máxima · Acesso total a abas, produção, advertências, auditoria e logins',
    allowedTabs: ['controle', 'produtos', 'funcionarios', 'producao-equipe', 'historico', 'ordens', 'relatorios', 'auditoria', 'usuarios'],
    actions: {
      canProduce: true,
      canOperateMachines: true,
      canSaveAndReset: true,
      canManageCatalogs: true,
      canManageWarnings: true,
      canDeleteRecords: true,
      canManageUsers: true,
    },
  },
  {
    id: 'supervisor',
    label: 'Supervisor',
    priorityOrder: 2,
    summary: 'Prioridade alta · Opera produção, cadastros, OS e relatórios',
    allowedTabs: ['controle', 'produtos', 'funcionarios', 'producao-equipe', 'historico', 'ordens', 'relatorios'],
    actions: {
      canProduce: true,
      canOperateMachines: true,
      canSaveAndReset: true,
      canManageCatalogs: true,
      canManageWarnings: false,
      canDeleteRecords: false,
      canManageUsers: false,
    },
  },
  {
    id: 'operador',
    label: 'Operador',
    priorityOrder: 3,
    summary: 'Prioridade operacional · Aponta produção e acompanha máquinas/OS',
    allowedTabs: ['controle', 'ordens'],
    actions: {
      canProduce: true,
      canOperateMachines: false,
      canSaveAndReset: false,
      canManageCatalogs: false,
      canManageWarnings: false,
      canDeleteRecords: false,
      canManageUsers: false,
    },
  },
  {
    id: 'visualizador',
    label: 'Visualizador',
    priorityOrder: 4,
    summary: 'Prioridade leitura · Apenas consulta painéis e relatórios liberados',
    allowedTabs: ['controle', 'ordens', 'relatorios'],
    actions: {
      canProduce: false,
      canOperateMachines: false,
      canSaveAndReset: false,
      canManageCatalogs: false,
      canManageWarnings: false,
      canDeleteRecords: false,
      canManageUsers: false,
    },
  },
];

export function getRolePresetConfig(preset: UserRolePreset): RolePresetDefinition {
  return (
    ROLE_PRESETS.find((r) => r.id === preset) ||
    ROLE_PRESETS[2]
  );
}

export function getRoleLabel(preset: UserRolePreset): string {
  if (preset === 'personalizado') return 'Personalizado';
  return ROLE_PRESETS.find((r) => r.id === preset)?.label || 'Operador';
}

export function sanitizePermissionsInput(
  rolePreset: UserRolePreset,
  incomingTabs?: unknown,
  incomingActions?: Partial<Record<keyof UserActionPermissions, unknown>>
): { rolePreset: UserRolePreset; allowedTabs: NavModule[]; actions: UserActionPermissions } {
  const validTabIds = new Set(APP_TABS.map((t) => t.id));
  const fallback = getRolePresetConfig(rolePreset);

  const rawTabs = Array.isArray(incomingTabs)
    ? incomingTabs.filter((id): id is NavModule => typeof id === 'string' && validTabIds.has(id as NavModule))
    : [...fallback.allowedTabs];

  const dedupedTabs = Array.from(new Set<NavModule>(rawTabs));
  const actions: UserActionPermissions = {
    canProduce:
      incomingActions && typeof incomingActions.canProduce === 'boolean'
        ? incomingActions.canProduce
        : fallback.actions.canProduce,
    canOperateMachines:
      incomingActions && typeof incomingActions.canOperateMachines === 'boolean'
        ? incomingActions.canOperateMachines
        : fallback.actions.canOperateMachines,
    canSaveAndReset:
      incomingActions && typeof incomingActions.canSaveAndReset === 'boolean'
        ? incomingActions.canSaveAndReset
        : fallback.actions.canSaveAndReset,
    canManageCatalogs:
      incomingActions && typeof incomingActions.canManageCatalogs === 'boolean'
        ? incomingActions.canManageCatalogs
        : fallback.actions.canManageCatalogs,
    canManageWarnings:
      incomingActions && typeof incomingActions.canManageWarnings === 'boolean'
        ? incomingActions.canManageWarnings
        : fallback.actions.canManageWarnings,
    canDeleteRecords:
      incomingActions && typeof incomingActions.canDeleteRecords === 'boolean'
        ? incomingActions.canDeleteRecords
        : fallback.actions.canDeleteRecords,
    canManageUsers:
      incomingActions && typeof incomingActions.canManageUsers === 'boolean'
        ? incomingActions.canManageUsers
        : fallback.actions.canManageUsers,
  };

  // Ensure consistency: canManageUsers unlocks 'usuarios' tab automatically
  const finalTabs: NavModule[] = actions.canManageUsers && !dedupedTabs.includes('usuarios')
    ? [...dedupedTabs, 'usuarios']
    : !actions.canManageUsers
    ? dedupedTabs.filter((t) => t !== 'usuarios')
    : dedupedTabs;

  return {
    rolePreset: rolePreset === 'admin' || rolePreset === 'supervisor' || rolePreset === 'operador' || rolePreset === 'visualizador' || rolePreset === 'personalizado'
      ? rolePreset
      : 'operador',
    allowedTabs: finalTabs.length > 0 ? finalTabs : ['controle'],
    actions,
  };
}
