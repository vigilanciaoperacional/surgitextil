export type NavModule =
  | 'painel'
  | 'produtos'
  | 'materias-primas'
  | 'ordens'
  | 'controle'
  | 'funcionarios'
  | 'producao-equipe'
  | 'perdas'
  | 'relatorios'
  | 'historico'
  | 'auditoria'
  | 'usuarios';

export type UserRolePreset = 'admin' | 'supervisor' | 'operador' | 'visualizador' | 'personalizado';

export interface UserActionPermissions {
  canProduce: boolean;
  canOperateMachines: boolean;
  canSaveAndReset: boolean;
  canManageCatalogs: boolean;
  canManageWarnings: boolean;
  canDeleteRecords: boolean;
  canManageUsers: boolean;
}

export interface AuthUserRecord {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  rolePreset: UserRolePreset;
  allowedTabs: NavModule[];
  actions: UserActionPermissions;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export type PublicAuthUser = Omit<AuthUserRecord, 'passwordHash'>;

export interface AuthStatusResponse {
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  authDisabled?: boolean;
}

export type ProductCategory = 'Malharia' | 'Tecido Plano' | 'Acabamento Especial' | 'Malha Ribana';
export type MaterialCategory = 'Fios' | 'Elastano' | 'Corantes' | 'Químicos' | 'Embalagens';
export type OrderStatus = 'Pendente' | 'Em Produção' | 'Concluído';
export type OrderPriority = 'Normal' | 'Alta' | 'Urgente';
export type EmployeeSector = string;
export type EmployeeStatus = 'Ativo' | 'Férias' | 'Afastado';

export type MachineStatus = 'Em Operação' | 'Parada' | 'Manutenção';

export type MaintenanceOrderStatus = 'Aberta' | 'Concluída';

export interface MaintenanceOrder {
  id: string;
  osNumber: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  reason: string;
  status: MaintenanceOrderStatus;
  openedAt: string;
  closedAt?: string;
  durationMinutes?: number;
  teamLabel?: string;
  reallocatedToCode?: string;
  reallocatedToName?: string;
  resolutionNote?: string;
}

export interface MachineOperatorSlot {
  id: string;
  label: 'Colador Esquerda' | 'Colador Direita' | 'Arremate 1' | 'Arremate 2';
  operatorId: string;
  operatorName: string;
}

export type TeamMovementEventType =
  | 'Saída por Manutenção'
  | 'Retorno à Máquina Original'
  | 'Nova Mudança / Troca';

export interface TeamMovementMember {
  slotLabel: MachineOperatorSlot['label'];
  operatorId: string;
  operatorName: string;
}

export interface TeamMovementRecord {
  id: string;
  teamKey?: string;
  timestamp: string;
  eventType: TeamMovementEventType;
  fromMachineId: string;
  fromMachineCode: string;
  fromMachineName: string;
  toMachineId: string;
  toMachineCode: string;
  toMachineName: string;
  reason: string;
  transferredQty?: number;
  members: TeamMovementMember[];
  teamSummary: string;
}

export interface MachineReallocatedOut {
  toMachineId: string;
  toMachineCode: string;
  toMachineName: string;
  reason: string;
  movedAt: string;
  coladores: [MachineOperatorSlot, MachineOperatorSlot];
  arremates: [MachineOperatorSlot, MachineOperatorSlot];
}

export interface MachineReallocatedIn {
  fromMachineId: string;
  fromMachineCode: string;
  fromMachineName: string;
  reason: string;
  movedAt: string;
  previousStatus: MachineStatus;
  previousProductId?: string;
  previousMaterialName?: string;
  previousUnitLabel?: string;
  previousDailyGoal?: number;
  previousColadores: [MachineOperatorSlot, MachineOperatorSlot];
  previousArremates: [MachineOperatorSlot, MachineOperatorSlot];
}

export interface MachineUnit {
  id: string;
  code: string;
  name: string;
  sector: string;
  status: MachineStatus;
  statusReason?: string;
  statusUpdatedAt?: string;
  activeOsId?: string;
  activeOsNumber?: string;
  reallocatedTo?: MachineReallocatedOut;
  reallocatedFrom?: MachineReallocatedIn;
  orderId?: string;
  opNumber?: string;
  producedQty: number;
  savedQty?: number;
  lastSavedDate?: string;
  lastSavedAt?: string;
  lastResetDate?: string;
  productId?: string;
  materialName?: string;
  unitLabel?: string;
  dailyGoal?: number;
  waitingMaintenanceStartedAt?: string;
  maintenanceWaitMinutes?: number;
  coladores: [MachineOperatorSlot, MachineOperatorSlot];
  arremates: [MachineOperatorSlot, MachineOperatorSlot];
}

export type WasteReason =
  | 'Defeito de Tecelagem'
  | 'Mancha / Tingimento'
  | 'Quebra de Fio'
  | 'Erro de Setup'
  | 'Avaria de Máquina'
  | 'Sobra de Corte';

export type HistoryType =
  | 'Ordem de Produção'
  | 'Apontamento'
  | 'Entrada Matéria-Prima'
  | 'Saída Matéria-Prima'
  | 'Máquina / Estação'
  | 'Perda / Desperdício'
  | 'Fechamento do Dia'
  | 'Cadastro';

export interface Product {
  id: string;
  code: string;
  name: string;
  category?: ProductCategory | string;
  unit: 'un' | 'aventais' | 'm' | 'kg' | 'pares' | string;
  dailyGoal?: number;
  unitCost: number;
  salePrice: number;
  stockQty: number;
  minStock: number;
  location: string;
  rawMaterialId?: string;
  rawMaterialPerUnit?: number;
  notes?: string;
  updatedAt: string;
}

export interface RawMaterial {
  id: string;
  code: string;
  name: string;
  category: MaterialCategory;
  unit: 'kg' | 'L' | 'un';
  stockQty: number;
  minStock: number;
  unitCost: number;
  supplier: string;
  batchCode: string;
  location: string;
  updatedAt: string;
}

export type EmployeeWorkSide = 'Esquerdo' | 'Direito' | 'Ambos';

export interface Employee {
  id: string;
  badge: string;
  name: string;
  role: string;
  sector: EmployeeSector;
  shift?: string;
  status: EmployeeStatus;
  workSide?: EmployeeWorkSide;
  photoUrl?: string;
}

export type EmployeeWarningType = 'Verbal' | 'Escrita' | 'Suspensão';

export interface EmployeeWarning {
  id: string;
  employeeId: string;
  employeeBadge: string;
  employeeName: string;
  type: EmployeeWarningType;
  date: string;
  reason: string;
  appliedByUserId: string;
  appliedByUsername: string;
  appliedByName: string;
  createdAt: string;
}

export type AuditModule =
  | 'Controle de Produção'
  | 'Produtos'
  | 'Funcionários'
  | 'Advertências'
  | 'Ordens de Serviço'
  | 'Usuários'
  | 'Acesso'
  | 'Matéria-Prima'
  | 'Perdas';

export interface AuditFieldChange {
  field: string;
  before?: string;
  after?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorUsername: string;
  actorName: string;
  actorRole: UserRolePreset;
  module: AuditModule;
  action: string;
  targetType: string;
  targetId?: string;
  targetLabel: string;
  summary: string;
  changes?: AuditFieldChange[];
}

export interface ProductionOrder {
  id: string;
  opNumber: string;
  productId: string;
  productName: string;
  productCode: string;
  unit: string;
  plannedQty: number;
  producedQty: number;
  status: OrderStatus;
  priority: OrderPriority;
  employeeId: string;
  employeeName: string;
  sector: string;
  machine: string;
  startDate: string;
  dueDate: string;
  completedAt?: string;
  notes?: string;
  createdAt: string;
}

export interface ProductionLog {
  id: string;
  orderId: string;
  opNumber: string;
  productId: string;
  productName: string;
  employeeId: string;
  employeeName: string;
  operatorIds?: string[];
  coladorIds?: string[];
  coladorNames?: string[];
  materialName?: string;
  dailyGoal?: number;
  quantity: number;
  lotCode?: string;
  shift?: string;
  date: string;
  machineCode?: string;
  stationLabel?: string;
  notes?: string;
  createdAt: string;
}

export interface WasteRecord {
  id: string;
  date: string;
  tableNumber: string;
  quantity: number;
  itemType?: 'Matéria-Prima' | 'Produto em Processo';
  itemId?: string;
  itemName?: string;
  unit?: string;
  estimatedCost?: number;
  reason?: WasteReason;
  orderId?: string;
  opNumber?: string;
  employeeId?: string;
  employeeName?: string;
  deductFromStock?: boolean;
  notes?: string;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  type: HistoryType;
  reference: string;
  description: string;
  quantityDelta?: number;
  unit?: string;
  responsible: string;
}

export interface DailyClosure {
  id: string;
  date: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  materialName: string;
  dailyGoal: number;
  baseDailyGoal?: number;
  maintenanceWaitMinutes?: number;
  goalDeduction?: number;
  quantity: number;
  pct: number;
  achieved: boolean;
  teamLabel: string;
  coladorIds: string[];
  coladorNames: string[];
  source: 'manual' | 'auto-reset';
  savedAt: string;
}

export interface SimulationStatus {
  active: boolean;
  hasBackup: boolean;
  rangeLabel?: string;
  appliedAt?: string;
}

export type SimulationBackupSnapshot = Omit<
  SugirtextilDatabase,
  'authUsers' | 'auditLogs' | 'simulationBackup' | 'simulationInitialized' | 'simulationStatus'
>;

export interface SugirtextilDatabase {
  products: Product[];
  rawMaterials: RawMaterial[];
  employees: Employee[];
  orders: ProductionOrder[];
  machines: MachineUnit[];
  productionLogs: ProductionLog[];
  dailyClosures?: DailyClosure[];
  teamMovements?: TeamMovementRecord[];
  maintenanceOrders?: MaintenanceOrder[];
  wasteRecords: WasteRecord[];
  history: HistoryEntry[];
  employeeWarnings?: EmployeeWarning[];
  auditLogs?: AuditLogEntry[];
  authUsers?: AuthUserRecord[];
  lastResetPromptDate?: string;
  simulationInitialized?: boolean;
  simulationStatus?: SimulationStatus;
  simulationBackup?: SimulationBackupSnapshot | null;
}
