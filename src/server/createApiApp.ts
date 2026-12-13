import crypto from 'crypto';
import express from 'express';
import type {
  AuditFieldChange,
  AuditLogEntry,
  AuditModule,
  AuthUserRecord,
  DailyClosure,
  Employee,
  EmployeeWarning,
  EmployeeWarningType,
  EmployeeWorkSide,
  HistoryEntry,
  MachineOperatorSlot,
  MachineStatus,
  MachineUnit,
  MaintenanceOrder,
  NavModule,
  OrderStatus,
  Product,
  ProductionLog,
  ProductionOrder,
  PublicAuthUser,
  RawMaterial,
  SugirtextilDatabase,
  TeamMovementEventType,
  TeamMovementMember,
  TeamMovementRecord,
  UserActionPermissions,
  UserRolePreset,
  WasteRecord,
} from '../types.ts';
import { getRolePresetConfig, sanitizePermissionsInput } from '../utils/authPresets.ts';
import { computeMaintenanceGoalInfo } from '../utils/productionAnalytics.ts';
import {
  applyMonthlySimulationToDb,
  createSimulationBackupSnapshot,
  restoreSimulationBackupSnapshot,
  SIMULATION_RANGE_LABEL,
} from './simulationData.ts';

export interface RevokedTokenEntry {
  tokenHash: string;
  exp: number;
}

export interface ServerSecurityState {
  sessionSecret?: string;
  revokedTokens?: RevokedTokenEntry[];
}

export interface StorageAdapter {
  readRawDb: () => Promise<SugirtextilDatabase | null>;
  writeDb: (db: SugirtextilDatabase) => Promise<void>;
  readSecurityState?: () => Promise<ServerSecurityState>;
  writeSecurityState?: (state: ServerSecurityState) => Promise<void>;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export function buildInitialMachines(_employees: Employee[]): MachineUnit[] {
  return Array.from({ length: 20 }, (_, idx) => {
    const num = idx + 1;
    const code = `M-${String(num).padStart(2, '0')}`;
    const id = `maq-${String(num).padStart(2, '0')}`;

    const makeEmptySlot = (suffix: string, label: MachineOperatorSlot['label']): MachineOperatorSlot => ({
      id: `${id}-${suffix}`,
      label,
      operatorId: '',
      operatorName: '',
    });

    return {
      id,
      code,
      name: `Máquina ${String(num).padStart(2, '0')}`,
      sector: idx < 10 ? 'Linha A · Confecção' : 'Linha B · Acabamento',
      status: 'Parada',
      producedQty: 0,
      savedQty: 0,
      lastResetDate: new Date().toISOString().slice(0, 10),
      materialName: idx < 10 ? 'Material Padrão' : 'Aventais',
      dailyGoal: idx < 10 ? 3300 : 2200,
      coladores: [
        makeEmptySlot('col-esq', 'Colador Esquerda'),
        makeEmptySlot('col-dir', 'Colador Direita'),
      ],
      arremates: [
        makeEmptySlot('arr-1', 'Arremate 1'),
        makeEmptySlot('arr-2', 'Arremate 2'),
      ],
    };
  });
}

export function createBaseSeedData(): SugirtextilDatabase {
  const today = new Date();
  const fmt = (offsetDays: number): string => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };
  const isoOffset = (offsetHours: number): string => {
    const d = new Date(today);
    d.setHours(d.getHours() + offsetHours);
    return d.toISOString();
  };

  const rawMaterials: RawMaterial[] = [
    {
      id: 'mp-1',
      code: 'MP-FIO-301',
      name: 'Fio Algodão Penteado 30/1',
      category: 'Fios',
      unit: 'kg',
      stockQty: 1840,
      minStock: 600,
      unitCost: 28.5,
      supplier: 'Fiação Meridional S.A.',
      batchCode: 'LT-8841-A',
      location: 'Almoxarifado Fios · A1',
      updatedAt: isoOffset(-6),
    },
    {
      id: 'mp-2',
      code: 'MP-POL-150',
      name: 'Fio Poliéster Texturizado 150D',
      category: 'Fios',
      unit: 'kg',
      stockQty: 920,
      minStock: 450,
      unitCost: 19.8,
      supplier: 'PoliSul Fibras',
      batchCode: 'LT-3109-C',
      location: 'Almoxarifado Fios · A3',
      updatedAt: isoOffset(-12),
    },
    {
      id: 'mp-3',
      code: 'MP-ELA-040',
      name: 'Elastano 40D Alta Recuperação',
      category: 'Elastano',
      unit: 'kg',
      stockQty: 145,
      minStock: 200,
      unitCost: 54.0,
      supplier: 'TechFiber Brasil',
      batchCode: 'LT-1192-E',
      location: 'Almoxarifado Fios · B2',
      updatedAt: isoOffset(-18),
    },
    {
      id: 'mp-4',
      code: 'MP-FIO-101',
      name: 'Fio Índigo Open-End 10/1',
      category: 'Fios',
      unit: 'kg',
      stockQty: 1320,
      minStock: 500,
      unitCost: 24.2,
      supplier: 'Têxtil Vale Norte',
      batchCode: 'LT-7730-D',
      location: 'Almoxarifado Fios · C1',
      updatedAt: isoOffset(-24),
    },
    {
      id: 'mp-5',
      code: 'MP-COR-AZM',
      name: 'Corante Reativo Azul Marinho',
      category: 'Corantes',
      unit: 'L',
      stockQty: 68,
      minStock: 80,
      unitCost: 89.0,
      supplier: 'Química Cromatex',
      batchCode: 'LT-5042-Q',
      location: 'Depósito Químico · Q2',
      updatedAt: isoOffset(-30),
    },
    {
      id: 'mp-6',
      code: 'MP-AMA-012',
      name: 'Amaciante Silicone Industrial',
      category: 'Químicos',
      unit: 'L',
      stockQty: 260,
      minStock: 100,
      unitCost: 34.5,
      supplier: 'Química Cromatex',
      batchCode: 'LT-4980-S',
      location: 'Depósito Químico · Q4',
      updatedAt: isoOffset(-36),
    },
  ];

  const products: Product[] = [
    {
      id: 'prod-1',
      code: 'SUG-MAL-001',
      name: 'Malha Jersey Penteada 30/1',
      category: 'Malharia',
      unit: 'm',
      dailyGoal: 3300,
      unitCost: 14.9,
      salePrice: 24.5,
      stockQty: 2450,
      minStock: 1000,
      location: 'Linha A',
      rawMaterialId: 'mp-1',
      rawMaterialPerUnit: 0.24,
      updatedAt: isoOffset(-4),
    },
    {
      id: 'prod-2',
      code: 'SUG-PLA-002',
      name: 'Sarja 3x1 Algodão Peletizada',
      category: 'Tecido Plano',
      unit: 'm',
      dailyGoal: 3300,
      unitCost: 22.4,
      salePrice: 36.0,
      stockQty: 1380,
      minStock: 800,
      location: 'Linha A',
      rawMaterialId: 'mp-1',
      rawMaterialPerUnit: 0.36,
      updatedAt: isoOffset(-10),
    },
    {
      id: 'prod-3',
      code: 'SUG-PLA-003',
      name: 'Denim Indigo 12oz Stretch',
      category: 'Tecido Plano',
      unit: 'm',
      dailyGoal: 3300,
      unitCost: 26.8,
      salePrice: 43.9,
      stockQty: 640,
      minStock: 900,
      location: 'Linha B',
      rawMaterialId: 'mp-4',
      rawMaterialPerUnit: 0.42,
      updatedAt: isoOffset(-15),
    },
    {
      id: 'prod-4',
      code: 'SUG-RIB-004',
      name: 'Ribana Canelada 2x1 com Elastano',
      category: 'Malha Ribana',
      unit: 'kg',
      dailyGoal: 3300,
      unitCost: 42.1,
      salePrice: 66.0,
      stockQty: 410,
      minStock: 250,
      location: 'Linha A',
      rawMaterialId: 'mp-3',
      rawMaterialPerUnit: 0.12,
      updatedAt: isoOffset(-20),
    },
    {
      id: 'prod-5',
      code: 'SUG-ACA-005',
      name: 'Tricoline Misto Antimicrobiano',
      category: 'Acabamento Especial',
      unit: 'm',
      dailyGoal: 3300,
      unitCost: 18.6,
      salePrice: 31.0,
      stockQty: 1920,
      minStock: 750,
      location: 'Linha B',
      rawMaterialId: 'mp-2',
      rawMaterialPerUnit: 0.22,
      updatedAt: isoOffset(-28),
    },
  ];

  const employees: Employee[] = [
    {
      id: 'emp-1',
      badge: 'SUG-014',
      name: 'Carlos Eduardo Lima',
      role: 'Operador Colador',
      sector: 'Tecelagem',
      status: 'Ativo',
    },
    {
      id: 'emp-2',
      badge: 'SUG-022',
      name: 'Fernanda Souza Ribeiro',
      role: 'Operadora de Arremate',
      sector: 'Malharia',
      status: 'Ativo',
    },
    {
      id: 'emp-3',
      badge: 'SUG-031',
      name: 'Marcos Vinícius Prado',
      role: 'Operador Colador',
      sector: 'Tinturaria',
      status: 'Ativo',
    },
    {
      id: 'emp-4',
      badge: 'SUG-045',
      name: 'Juliana Alves Mendes',
      role: 'Operadora de Arremate',
      sector: 'Acabamento',
      status: 'Ativo',
    },
    {
      id: 'emp-5',
      badge: 'SUG-058',
      name: 'Roberto Ferreira Costa',
      role: 'Inspetor de Qualidade Têxtil',
      sector: 'Qualidade',
      status: 'Ativo',
    },
  ];

  const machines = buildInitialMachines(employees);

  return {
    products,
    rawMaterials,
    employees,
    orders: [],
    machines,
    productionLogs: [],
    dailyClosures: [],
    teamMovements: [],
    maintenanceOrders: [],
    wasteRecords: [],
    history: [],
    employeeWarnings: [],
    auditLogs: [],
    authUsers: [],
    lastResetPromptDate: fmt(0),
    simulationInitialized: false,
    simulationStatus: { active: false, hasBackup: false },
    simulationBackup: null,
  };
}

export function createSeedData(): SugirtextilDatabase {
  const base = createBaseSeedData();
  base.simulationBackup = createSimulationBackupSnapshot(base);
  applyMonthlySimulationToDb(base);
  return base;
}

function pushHistory(db: SugirtextilDatabase, entry: Omit<HistoryEntry, 'id' | 'timestamp'>): void {
  const newEntry: HistoryEntry = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.history.unshift(newEntry);
}

const MAX_AUDIT_ENTRIES = 1500;

function pushAudit(
  db: SugirtextilDatabase,
  actor: AuthUserRecord | null | undefined,
  entry: {
    module: AuditModule;
    action: string;
    targetType: string;
    targetId?: string;
    targetLabel: string;
    summary: string;
    changes?: AuditFieldChange[];
  }
): void {
  if (!Array.isArray(db.auditLogs)) {
    db.auditLogs = [];
  }
  const cleanChanges = entry.changes?.filter((c) => (c.before ?? '') !== (c.after ?? ''));
  const record: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorId: actor?.id || 'sistema',
    actorUsername: actor?.username || 'sistema',
    actorName: actor?.name || 'Sistema',
    actorRole: actor?.rolePreset || 'admin',
    module: entry.module,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel,
    summary: entry.summary,
    changes: cleanChanges && cleanChanges.length > 0 ? cleanChanges : undefined,
  };
  db.auditLogs.unshift(record);
  if (db.auditLogs.length > MAX_AUDIT_ENTRIES) {
    db.auditLogs = db.auditLogs.slice(0, MAX_AUDIT_ENTRIES);
  }
}

function cloneSlots(slots: [MachineOperatorSlot, MachineOperatorSlot]): [MachineOperatorSlot, MachineOperatorSlot] {
  return [{ ...slots[0] }, { ...slots[1] }];
}

function clearSlots(slots: [MachineOperatorSlot, MachineOperatorSlot]): [MachineOperatorSlot, MachineOperatorSlot] {
  return [
    { ...slots[0], operatorId: '', operatorName: '' },
    { ...slots[1], operatorId: '', operatorName: '' },
  ];
}

function hasAnyOperator(machine: Pick<MachineUnit, 'coladores' | 'arremates'>): boolean {
  return [...machine.coladores, ...machine.arremates].some((s) => Boolean(s.operatorId));
}

function formatTeamLabel(
  coladores: [MachineOperatorSlot, MachineOperatorSlot],
  arremates: [MachineOperatorSlot, MachineOperatorSlot]
): string {
  const colNames = coladores.map((c) => c.operatorName).filter(Boolean).join(' / ') || 'Sem colador';
  const arrNames = arremates.map((a) => a.operatorName).filter(Boolean).join(' / ') || 'Sem arremate';
  return `${colNames} · ${arrNames}`;
}

function applyTeamOperators(
  targetSlots: [MachineOperatorSlot, MachineOperatorSlot],
  sourceSlots: [MachineOperatorSlot, MachineOperatorSlot]
): [MachineOperatorSlot, MachineOperatorSlot] {
  return [
    { ...targetSlots[0], operatorId: sourceSlots[0].operatorId, operatorName: sourceSlots[0].operatorName },
    { ...targetSlots[1], operatorId: sourceSlots[1].operatorId, operatorName: sourceSlots[1].operatorName },
  ];
}

function transferActiveProduction(
  db: SugirtextilDatabase,
  fromMachine: MachineUnit,
  toMachine: MachineUnit
): number {
  const movedProduced = Number(fromMachine.producedQty || 0);
  const movedSaved = Number(fromMachine.savedQty || 0);
  if (movedProduced <= 0 && movedSaved <= 0) {
    fromMachine.producedQty = 0;
    fromMachine.savedQty = 0;
    return 0;
  }

  toMachine.producedQty = Number(((toMachine.producedQty || 0) + movedProduced).toFixed(2));
  toMachine.savedQty = Number(((toMachine.savedQty || 0) + movedSaved).toFixed(2));

  if (movedSaved > 0 && fromMachine.lastSavedDate) {
    toMachine.lastSavedDate = fromMachine.lastSavedDate;
    toMachine.lastSavedAt = fromMachine.lastSavedAt;
    if (Array.isArray(db.dailyClosures)) {
      for (const closure of db.dailyClosures) {
        if (closure.machineId === fromMachine.id && closure.date === fromMachine.lastSavedDate) {
          closure.machineId = toMachine.id;
          closure.machineCode = toMachine.code;
          closure.machineName = toMachine.name;
        }
      }
    }
  }

  if (movedProduced > 0 && Array.isArray(db.productionLogs)) {
    const minDate = fromMachine.lastResetDate || '1970-01-01';
    let remainingToMove = movedProduced;
    const candidateLogs = db.productionLogs
      .filter((l) => l.machineCode === fromMachine.code && l.date.slice(0, 10) >= minDate)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    for (const log of candidateLogs) {
      if (remainingToMove <= 0.0001) break;
      log.orderId = toMachine.id;
      log.opNumber = toMachine.code;
      log.machineCode = toMachine.code;
      remainingToMove = Number((remainingToMove - Number(log.quantity || 0)).toFixed(2));
    }
  }

  fromMachine.producedQty = 0;
  fromMachine.savedQty = 0;
  fromMachine.lastSavedDate = undefined;
  fromMachine.lastSavedAt = undefined;

  return movedProduced;
}

function buildTeamSnapshot(
  coladores: [MachineOperatorSlot, MachineOperatorSlot],
  arremates: [MachineOperatorSlot, MachineOperatorSlot]
): { teamKey: string; members: TeamMovementMember[]; teamSummary: string } {
  const members: TeamMovementMember[] = [...coladores, ...arremates]
    .filter((slot) => Boolean(slot.operatorId))
    .map((slot) => ({
      slotLabel: slot.label,
      operatorId: slot.operatorId,
      operatorName: slot.operatorName,
    }));
  const colIds = coladores.map((c) => c.operatorId).filter(Boolean).sort();
  const arrIds = arremates.map((a) => a.operatorId).filter(Boolean).sort();
  const teamKey = `col:${colIds.join(',')}|arr:${arrIds.join(',')}`;
  const colNames = coladores.map((c) => c.operatorName).filter(Boolean).join(' / ') || 'Sem operador';
  const arrNames = arremates.map((a) => a.operatorName).filter(Boolean).join(' / ') || 'Sem operador';
  const teamSummary = `Col: ${colNames} · Arr: ${arrNames}`;
  return { teamKey, members, teamSummary };
}

function pushTeamMovement(
  db: SugirtextilDatabase,
  entry: {
    eventType: TeamMovementEventType;
    fromMachine: MachineUnit;
    toMachine: MachineUnit;
    reason: string;
    transferredQty?: number;
    coladores: [MachineOperatorSlot, MachineOperatorSlot];
    arremates: [MachineOperatorSlot, MachineOperatorSlot];
    timestamp?: string;
  }
): TeamMovementRecord {
  if (!Array.isArray(db.teamMovements)) {
    db.teamMovements = [];
  }
  const { teamKey, members, teamSummary } = buildTeamSnapshot(entry.coladores, entry.arremates);
  const record: TeamMovementRecord = {
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    teamKey,
    timestamp: entry.timestamp || new Date().toISOString(),
    eventType: entry.eventType,
    fromMachineId: entry.fromMachine.id,
    fromMachineCode: entry.fromMachine.code,
    fromMachineName: entry.fromMachine.name,
    toMachineId: entry.toMachine.id,
    toMachineCode: entry.toMachine.code,
    toMachineName: entry.toMachine.name,
    reason: entry.reason,
    transferredQty: entry.transferredQty && entry.transferredQty > 0 ? entry.transferredQty : undefined,
    members,
    teamSummary,
  };
  db.teamMovements.unshift(record);
  return record;
}

function generateNextOsNumber(db: SugirtextilDatabase): string {
  const year = new Date().getFullYear();
  const orders = Array.isArray(db.maintenanceOrders) ? db.maintenanceOrders : [];
  let maxSeq = 0;
  for (const order of orders) {
    const match = order.osNumber.match(/OS-\d{4}-(\d+)/);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return `OS-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

function openOrUpdateMaintenanceOrder(
  db: SugirtextilDatabase,
  machine: MachineUnit,
  options: {
    reason: string;
    teamLabel?: string;
    reallocatedTo?: { code: string; name: string };
    timestamp?: string;
    skipHistory?: boolean;
  }
): MaintenanceOrder {
  if (!Array.isArray(db.maintenanceOrders)) {
    db.maintenanceOrders = [];
  }
  const cleanReason = options.reason.trim() || 'Manutenção em andamento';
  const existing = db.maintenanceOrders.find(
    (o) => o.machineId === machine.id && o.status === 'Aberta'
  );
  if (existing) {
    existing.reason = cleanReason;
    if (options.teamLabel) existing.teamLabel = options.teamLabel;
    if (options.reallocatedTo) {
      existing.reallocatedToCode = options.reallocatedTo.code;
      existing.reallocatedToName = options.reallocatedTo.name;
    }
    machine.activeOsId = existing.id;
    machine.activeOsNumber = existing.osNumber;
    return existing;
  }

  const order: MaintenanceOrder = {
    id: `os-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    osNumber: generateNextOsNumber(db),
    machineId: machine.id,
    machineCode: machine.code,
    machineName: machine.name,
    reason: cleanReason,
    status: 'Aberta',
    openedAt: options.timestamp || new Date().toISOString(),
    teamLabel: options.teamLabel || undefined,
    reallocatedToCode: options.reallocatedTo?.code,
    reallocatedToName: options.reallocatedTo?.name,
  };
  db.maintenanceOrders.unshift(order);
  machine.activeOsId = order.id;
  machine.activeOsNumber = order.osNumber;

  if (!options.skipHistory) {
    pushHistory(db, {
      type: 'Máquina / Estação',
      reference: order.osNumber,
      description: `Ordem de Serviço ${order.osNumber} aberta para ${machine.name} (${machine.code}) · Motivo: ${cleanReason}`,
      responsible: 'Manutenção / Supervisão',
    });
  }

  return order;
}

function closeOpenMaintenanceOrder(
  db: SugirtextilDatabase,
  machine: MachineUnit,
  options?: { resolutionNote?: string; timestamp?: string }
): MaintenanceOrder | null {
  if (!Array.isArray(db.maintenanceOrders)) {
    db.maintenanceOrders = [];
  }
  const existing = db.maintenanceOrders.find(
    (o) => o.machineId === machine.id && o.status === 'Aberta'
  );
  machine.activeOsId = undefined;
  machine.activeOsNumber = undefined;

  if (!existing) return null;

  const closedAt = options?.timestamp || new Date().toISOString();
  const openedMs = new Date(existing.openedAt).getTime();
  const closedMs = new Date(closedAt).getTime();
  const durationMinutes =
    Number.isFinite(openedMs) && Number.isFinite(closedMs)
      ? Math.max(0, Math.round((closedMs - openedMs) / 60000))
      : 0;

  existing.status = 'Concluída';
  existing.closedAt = closedAt;
  existing.durationMinutes = durationMinutes;
  existing.resolutionNote = options?.resolutionNote || 'Máquina retornou à operação';

  pushHistory(db, {
    type: 'Máquina / Estação',
    reference: existing.osNumber,
    description: `Ordem de Serviço ${existing.osNumber} encerrada (${machine.name} · ${existing.resolutionNote})`,
    responsible: 'Manutenção / Supervisão',
  });

  return existing;
}

function saveMachineOfficialClosure(
  db: SugirtextilDatabase,
  machine: MachineUnit,
  options: { date?: string; source: 'manual' | 'auto-reset' }
): DailyClosure | null {
  const produced = Number(machine.producedQty || 0);
  if (produced <= 0) return null;

  const todayYmd = new Date().toISOString().slice(0, 10);
  const latestMachineLog = db.productionLogs.find((l) => l.machineCode === machine.code);
  const closureDate =
    options.date?.trim().slice(0, 10) ||
    (options.source === 'auto-reset' && latestMachineLog ? latestMachineLog.date.slice(0, 10) : todayYmd);

  const materialName = (machine.materialName || 'Material Padrão').trim();
  const maintInfo = computeMaintenanceGoalInfo(machine);
  const dailyGoal = maintInfo.effectiveGoal;
  const pct =
    dailyGoal > 0
      ? Math.round((produced / dailyGoal) * 100)
      : produced > 0
      ? 100
      : 0;
  const achieved = dailyGoal > 0 ? produced >= dailyGoal : produced > 0;
  const unitLabel =
    machine.unitLabel ||
    (materialName.toLowerCase().includes('avental') || materialName.toLowerCase().includes('aventais')
      ? 'aventais'
      : 'un');

  const coladorEntries = [machine.coladores[0], machine.coladores[1]].filter(
    (c) => c.operatorId || c.operatorName
  );
  const coladorIds = Array.from(new Set(coladorEntries.map((c) => c.operatorId).filter(Boolean)));
  const coladorNames = Array.from(new Set(coladorEntries.map((c) => c.operatorName).filter(Boolean)));
  const teamLabel = formatTeamLabel(machine.coladores, machine.arremates);
  const nowIso = new Date().toISOString();

  if (!Array.isArray(db.dailyClosures)) {
    db.dailyClosures = [];
  }

  let closure: DailyClosure;
  const prevSavedQty = Number(machine.savedQty || 0);
  const existingIdx =
    prevSavedQty > 0 && machine.lastSavedDate === closureDate
      ? db.dailyClosures.findIndex((c) => c.machineId === machine.id && c.date === closureDate)
      : -1;

  if (existingIdx !== -1) {
    closure = {
      ...db.dailyClosures[existingIdx],
      materialName,
      dailyGoal,
      baseDailyGoal: maintInfo.baseGoal,
      maintenanceWaitMinutes: maintInfo.waitMinutes,
      goalDeduction: maintInfo.deduction,
      quantity: produced,
      pct,
      achieved,
      teamLabel,
      coladorIds,
      coladorNames,
      source: options.source,
      savedAt: nowIso,
    };
    db.dailyClosures[existingIdx] = closure;
  } else {
    closure = {
      id: `close-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: closureDate,
      machineId: machine.id,
      machineCode: machine.code,
      machineName: machine.name,
      materialName,
      dailyGoal,
      baseDailyGoal: maintInfo.baseGoal,
      maintenanceWaitMinutes: maintInfo.waitMinutes,
      goalDeduction: maintInfo.deduction,
      quantity: produced,
      pct,
      achieved,
      teamLabel,
      coladorIds,
      coladorNames,
      source: options.source,
      savedAt: nowIso,
    };
    db.dailyClosures.unshift(closure);
  }

  machine.savedQty = produced;
  machine.lastSavedDate = closureDate;
  machine.lastSavedAt = nowIso;

  const deductionSuffix =
    maintInfo.deduction > 0 ? ` · ajuste manutenção -${maintInfo.deduction}` : '';

  pushHistory(db, {
    type: 'Fechamento do Dia',
    reference: machine.code,
    description:
      options.source === 'auto-reset'
        ? `Fechamento salvo automaticamente ao zerar: ${produced} ${unitLabel} (${materialName} · ${pct}% da meta ${dailyGoal}${deductionSuffix}) na ${machine.name}`
        : `Fechamento oficial salvo: ${produced} ${unitLabel} (${materialName} · ${pct}% da meta ${dailyGoal}${deductionSuffix}) na ${machine.name}`,
    quantityDelta: produced,
    unit: unitLabel,
    responsible: teamLabel,
  });

  return closure;
}

function normalizeAndMigrateDb(parsed: SugirtextilDatabase): { db: SugirtextilDatabase; changed: boolean } {
  let changed = false;
  const needsMigration =
    !Array.isArray(parsed.machines) ||
    parsed.machines.length !== 20 ||
    typeof parsed.machines[0]?.producedQty !== 'number' ||
    !Array.isArray(parsed.machines[0]?.coladores) ||
    !Array.isArray(parsed.machines[0]?.arremates) ||
    parsed.machines[0]?.coladores?.[0]?.label !== 'Colador Esquerda';

  if (needsMigration) {
    parsed.machines = buildInitialMachines(parsed.employees || []);
    changed = true;
  }

  if (Array.isArray(parsed.machines)) {
    parsed.machines.forEach((machine, idx) => {
      if (machine.orderId !== undefined || machine.opNumber !== undefined) {
        delete machine.orderId;
        delete machine.opNumber;
        changed = true;
      }
      if (!machine.materialName || !machine.dailyGoal || machine.dailyGoal <= 0) {
        machine.materialName = idx < 10 ? 'Material Padrão' : 'Aventais';
        machine.dailyGoal = idx < 10 ? 3300 : 2200;
        changed = true;
      }
      if (typeof machine.savedQty !== 'number') {
        machine.savedQty = 0;
        changed = true;
      }
    });
  }

  if (Array.isArray(parsed.products)) {
    for (const product of parsed.products) {
      if (!product.dailyGoal || Number(product.dailyGoal) <= 0) {
        product.dailyGoal = 3300;
        changed = true;
      }
      if (!product.unit) {
        product.unit = 'un';
        changed = true;
      }
    }
  }

  if (!Array.isArray(parsed.dailyClosures)) {
    parsed.dailyClosures = [];
    changed = true;
  }

  if (!Array.isArray(parsed.teamMovements)) {
    parsed.teamMovements = [];
    changed = true;
  }

  if (!Array.isArray(parsed.maintenanceOrders)) {
    parsed.maintenanceOrders = [];
    changed = true;
  }

  if (!Array.isArray(parsed.authUsers)) {
    parsed.authUsers = [];
    changed = true;
  } else {
    for (const user of parsed.authUsers) {
      if (typeof user.actions?.canManageWarnings !== 'boolean') {
        user.actions = {
          ...user.actions,
          canManageWarnings: user.rolePreset === 'admin',
        };
        changed = true;
      }
      if (user.rolePreset === 'admin' && Array.isArray(user.allowedTabs) && !user.allowedTabs.includes('auditoria')) {
        user.allowedTabs = [...user.allowedTabs, 'auditoria'];
        changed = true;
      }
      if (
        Array.isArray(user.allowedTabs) &&
        user.allowedTabs.includes('funcionarios') &&
        !user.allowedTabs.includes('producao-equipe')
      ) {
        user.allowedTabs = [...user.allowedTabs, 'producao-equipe'];
        changed = true;
      }
    }
  }

  if (!Array.isArray(parsed.employeeWarnings)) {
    parsed.employeeWarnings = [];
    changed = true;
  }

  if (!Array.isArray(parsed.auditLogs)) {
    parsed.auditLogs = [];
    changed = true;
  }

  if (Array.isArray(parsed.machines)) {
    for (const machine of parsed.machines) {
      if (machine.status === 'Manutenção') {
        const existingOpen = parsed.maintenanceOrders.find(
          (o) => o.machineId === machine.id && o.status === 'Aberta'
        );
        if (!existingOpen) {
          const teamSnapshot = hasAnyOperator(machine)
            ? formatTeamLabel(machine.coladores, machine.arremates)
            : machine.reallocatedTo
            ? formatTeamLabel(machine.reallocatedTo.coladores, machine.reallocatedTo.arremates)
            : undefined;
          const os = openOrUpdateMaintenanceOrder(parsed, machine, {
            reason: machine.statusReason || 'Manutenção em andamento',
            teamLabel: teamSnapshot,
            reallocatedTo: machine.reallocatedTo
              ? { code: machine.reallocatedTo.toMachineCode, name: machine.reallocatedTo.toMachineName }
              : undefined,
            timestamp: machine.statusUpdatedAt || new Date().toISOString(),
            skipHistory: true,
          });
          machine.activeOsId = os.id;
          machine.activeOsNumber = os.osNumber;
          changed = true;
        } else if (machine.activeOsId !== existingOpen.id || machine.activeOsNumber !== existingOpen.osNumber) {
          machine.activeOsId = existingOpen.id;
          machine.activeOsNumber = existingOpen.osNumber;
          changed = true;
        }
      } else if (machine.activeOsId || machine.activeOsNumber) {
        machine.activeOsId = undefined;
        machine.activeOsNumber = undefined;
        changed = true;
      }
    }
  }

  if (Array.isArray(parsed.orders)) {
    for (const order of parsed.orders as (ProductionOrder & { machineAllocations?: unknown })[]) {
      if (order.machine && order.machine.startsWith('Dividida em')) {
        order.machine = 'Produção Geral';
        changed = true;
      }
      if ('machineAllocations' in order) {
        delete order.machineAllocations;
        changed = true;
      }
    }
  }

  if (Array.isArray(parsed.wasteRecords)) {
    parsed.wasteRecords.forEach((w, idx) => {
      if (!w.tableNumber) {
        w.tableNumber = `Mesa ${String((idx % 20) + 1).padStart(2, '0')}`;
        changed = true;
      }
    });
  }

  if (!parsed.simulationInitialized) {
    parsed.simulationBackup = createSimulationBackupSnapshot(parsed);
    applyMonthlySimulationToDb(parsed);
    changed = true;
  } else if (!parsed.simulationStatus) {
    parsed.simulationStatus = {
      active: false,
      hasBackup: Boolean(parsed.simulationBackup),
    };
    changed = true;
  }

  return { db: parsed, changed };
}

function normalizeUsername(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const MAX_EMPLOYEE_PHOTO_LENGTH = 280_000;
const ALLOWED_PHOTO_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

function sanitizeEmployeePhotoUrl(
  raw: unknown
): { ok: true; value?: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Formato de foto inválido.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: undefined };
  }
  if (trimmed.length > MAX_EMPLOYEE_PHOTO_LENGTH) {
    return { ok: false, error: 'A foto enviada é muito grande. Selecione uma imagem menor.' };
  }
  if (!ALLOWED_PHOTO_RE.test(trimmed)) {
    return { ok: false, error: 'Formato de imagem não suportado. Envie uma foto JPG, PNG ou WebP.' };
  }
  return { ok: true, value: trimmed };
}

const ALLOWED_WORK_SIDES = new Set<EmployeeWorkSide>(['Esquerdo', 'Direito', 'Ambos']);

function sanitizeEmployeeWorkSide(
  raw: unknown,
  fallback: EmployeeWorkSide = 'Ambos'
): { ok: true; value: EmployeeWorkSide } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: fallback };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Lado de trabalho inválido.' };
  }
  const trimmed = raw.trim() as EmployeeWorkSide;
  if (!ALLOWED_WORK_SIDES.has(trimmed)) {
    return { ok: false, error: 'Selecione um lado válido: Esquerdo, Direito ou Ambos.' };
  }
  return { ok: true, value: trimmed };
}

function sanitizeUser(user: AuthUserRecord): PublicAuthUser {
  const { passwordHash: _passwordHash, ...rest } = user;
  return rest;
}

function sanitizeDbForClient(db: SugirtextilDatabase): SugirtextilDatabase {
  const {
    authUsers: _authUsers,
    auditLogs: _auditLogs,
    simulationBackup,
    simulationInitialized: _simulationInitialized,
    ...rest
  } = db;
  return {
    ...rest,
    simulationStatus: db.simulationStatus
      ? {
          ...db.simulationStatus,
          hasBackup: Boolean(simulationBackup) || Boolean(db.simulationStatus.hasBackup),
        }
      : {
          active: false,
          hasBackup: Boolean(simulationBackup),
        },
  };
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_ACCESS_PASSWORD || '').trim();
}

function isAuthRequired(): boolean {
  return process.env.REQUIRE_AUTH === 'true';
}

function buildOpenAccessAdminUser(db: SugirtextilDatabase): AuthUserRecord {
  const existingAdmin = (db.authUsers || []).find((u) => u.active && u.actions.canManageUsers);
  if (existingAdmin) {
    return existingAdmin;
  }
  const adminPreset = getRolePresetConfig('admin');
  const nowIso = new Date().toISOString();
  return {
    id: 'usr-admin-direto',
    name: 'Administrador',
    username: 'admin',
    passwordHash: '',
    rolePreset: 'admin',
    allowedTabs: [...adminPreset.allowedTabs],
    actions: { ...adminPreset.actions },
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function verifyAdminAuthorization(
  db: SugirtextilDatabase,
  adminPassword: string,
  adminUsername?: string
): AuthUserRecord | { username: string; name: string } | null {
  if (!adminPassword) return null;
  const envPass = getEnvAdminPassword();
  const cleanAdminUser = normalizeUsername(adminUsername);
  const authUsers = db.authUsers || [];

  if (envPass && (!cleanAdminUser || cleanAdminUser === 'admin')) {
    if (safeEqualText(adminPassword, envPass)) {
      const existingAdmin = authUsers.find((u) => u.username === 'admin' && u.active);
      return existingAdmin || { username: 'admin', name: 'Administrador' };
    }
  }

  if (cleanAdminUser) {
    const targetAdmin = authUsers.find(
      (u) => u.username === cleanAdminUser && u.active && u.actions.canManageUsers
    );
    if (!targetAdmin) return null;
    if (envPass && targetAdmin.username === 'admin') {
      return safeEqualText(adminPassword, envPass) ? targetAdmin : null;
    }
    return verifyPassword(adminPassword, targetAdmin.passwordHash) ? targetAdmin : null;
  }

  for (const candidate of authUsers) {
    if (!candidate.active || !candidate.actions.canManageUsers) continue;
    if (verifyPassword(adminPassword, candidate.passwordHash)) {
      return candidate;
    }
  }
  return null;
}

const SESSION_COOKIE_NAME = 'surgitextil_session';
const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_TTL_MS / 1000);
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractBearerToken(req: express.Request): string {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function extractCookieToken(req: express.Request): string {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  const referer = String(req.headers.referer || '').toLowerCase();
  return Boolean(
    req.secure || proto === 'https' || origin.startsWith('https://') || referer.startsWith('https://')
  );
}

function buildSessionCookieHeader(req: express.Request, value: string, maxAgeSeconds: number): string {
  const base = `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly`;
  if (isHttpsRequest(req)) {
    return `${base}; Secure; SameSite=None; Partitioned`;
  }
  return `${base}; SameSite=Lax`;
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, SESSION_MAX_AGE_SECONDS));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0));
}

function isValidCookieCsrf(req: express.Request): boolean {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (!forwardedHost || originHost !== forwardedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }
  const xRequestedWith = String(req.headers['x-requested-with'] || '').trim();
  return xRequestedWith === 'XMLHttpRequest';
}

export function createApiApp(storage: StorageAdapter): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  let fallbackInMemorySecret: string | null = null;
  const fallbackRevoked = new Map<string, number>();

  async function readDb(): Promise<SugirtextilDatabase> {
    const raw = await storage.readRawDb();
    if (!raw) {
      const seed = createSeedData();
      await storage.writeDb(seed);
      return seed;
    }
    const { db, changed } = normalizeAndMigrateDb(raw);
    if (changed) {
      await storage.writeDb(db);
    }
    return db;
  }

  async function writeDb(db: SugirtextilDatabase): Promise<void> {
    await storage.writeDb(db);
  }

  async function getSecurityContext(): Promise<{ secret: string; revoked: RevokedTokenEntry[] }> {
    const envSecret = (process.env.SESSION_SECRET || '').trim();
    if (storage.readSecurityState && storage.writeSecurityState) {
      const state = await storage.readSecurityState();
      const now = Date.now();
      const prunedRevoked = (state.revokedTokens || []).filter((r) => r.exp > now);
      if (envSecret) {
        if (prunedRevoked.length !== (state.revokedTokens || []).length) {
          await storage.writeSecurityState({ ...state, revokedTokens: prunedRevoked });
        }
        return { secret: envSecret, revoked: prunedRevoked };
      }
      if (state.sessionSecret) {
        if (prunedRevoked.length !== (state.revokedTokens || []).length) {
          await storage.writeSecurityState({ ...state, revokedTokens: prunedRevoked });
        }
        return { secret: state.sessionSecret, revoked: prunedRevoked };
      }
      const generated = crypto.randomBytes(32).toString('hex');
      await storage.writeSecurityState({ sessionSecret: generated, revokedTokens: prunedRevoked });
      return { secret: generated, revoked: prunedRevoked };
    }

    if (envSecret) {
      const now = Date.now();
      const activeRevoked: RevokedTokenEntry[] = [];
      for (const [tokenHash, exp] of fallbackRevoked.entries()) {
        if (exp <= now) fallbackRevoked.delete(tokenHash);
        else activeRevoked.push({ tokenHash, exp });
      }
      return { secret: envSecret, revoked: activeRevoked };
    }

    if (!fallbackInMemorySecret) {
      fallbackInMemorySecret = crypto.randomBytes(32).toString('hex');
    }
    const now = Date.now();
    const activeRevoked: RevokedTokenEntry[] = [];
    for (const [tokenHash, exp] of fallbackRevoked.entries()) {
      if (exp <= now) fallbackRevoked.delete(tokenHash);
      else activeRevoked.push({ tokenHash, exp });
    }
    return { secret: fallbackInMemorySecret, revoked: activeRevoked };
  }

  async function createSessionToken(user: AuthUserRecord): Promise<string> {
    const { secret } = await getSecurityContext();
    const payload = Buffer.from(
      JSON.stringify({
        uid: user.id,
        username: user.username,
        exp: Date.now() + SESSION_TTL_MS,
      })
    ).toString('base64url');
    const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
  }

  async function parseSessionToken(
    token: string
  ): Promise<{ uid: string; username: string; exp: number } | null> {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const { secret, revoked } = await getSecurityContext();
    const tokenDigest = hashToken(token);
    if (revoked.some((r) => r.tokenHash === tokenDigest)) return null;

    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    if (!safeEqualText(sigB64, expectedSig)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
        uid?: string;
        username?: string;
        exp?: number;
      };
      if (!parsed.uid || !parsed.exp || parsed.exp <= Date.now()) return null;
      return { uid: parsed.uid, username: parsed.username || '', exp: parsed.exp };
    } catch {
      return null;
    }
  }

  async function revokeToken(token: string): Promise<void> {
    if (!token) return;
    const parts = token.split('.');
    let exp = Date.now() + SESSION_TTL_MS;
    if (parts.length === 2) {
      try {
        const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8')) as {
          exp?: number;
        };
        if (parsed.exp && parsed.exp > Date.now()) {
          exp = parsed.exp;
        }
      } catch {
        // fallback exp
      }
    }
    const tokenHash = hashToken(token);
    if (storage.readSecurityState && storage.writeSecurityState) {
      const state = await storage.readSecurityState();
      const now = Date.now();
      const nextRevoked = [
        ...(state.revokedTokens || []).filter((r) => r.exp > now && r.tokenHash !== tokenHash),
        { tokenHash, exp },
      ];
      await storage.writeSecurityState({ ...state, revokedTokens: nextRevoked });
    } else {
      fallbackRevoked.set(tokenHash, exp);
    }
  }

  const asyncHandler =
    (
      fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<void>
    ): express.RequestHandler =>
    (req, res, next) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };

  const api = express.Router();

  // Endpoints públicos de autenticação
  api.get(
    '/auth/status',
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const envAdminConfigured = Boolean(getEnvAdminPassword());
      if (!isAuthRequired()) {
        res.json({
          needsAdminSetup: false,
          envAdminConfigured,
          authDisabled: true,
        });
        return;
      }
      const db = await readDb();
      const hasDbAdmin = (db.authUsers || []).some((u) => u.active && u.actions.canManageUsers);
      res.json({
        needsAdminSetup: !envAdminConfigured && !hasDbAdmin,
        envAdminConfigured,
        authDisabled: false,
      });
    })
  );

  api.post(
    '/auth/setup-admin',
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const envAdminConfigured = Boolean(getEnvAdminPassword());
      const hasDbAdmin = (db.authUsers || []).some((u) => u.active && u.actions.canManageUsers);
      if (envAdminConfigured || hasDbAdmin) {
        res.status(409).json({ error: 'O administrador inicial já está configurado.' });
        return;
      }
      const body = (req.body || {}) as { name?: string; username?: string; password?: string };
      const name = body.name ? String(body.name).trim() : 'Administrador';
      const username = normalizeUsername(body.username || 'admin');
      const password = typeof body.password === 'string' ? body.password : '';
      if (!isValidUsername(username)) {
        res.status(400).json({ error: 'Usuário deve ter de 3 a 32 caracteres (letras, números, ponto, _ ou -).' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'A senha do administrador deve ter pelo menos 6 caracteres.' });
        return;
      }
      const adminPreset = getRolePresetConfig('admin');
      const nowIso = new Date().toISOString();
      const adminUser: AuthUserRecord = {
        id: `usr-${Date.now()}`,
        name: name || 'Administrador',
        username,
        passwordHash: hashPassword(password),
        rolePreset: 'admin',
        allowedTabs: [...adminPreset.allowedTabs],
        actions: { ...adminPreset.actions },
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: 'Configuração Inicial',
      };
      db.authUsers = [adminUser, ...(db.authUsers || [])];
      pushHistory(db, {
        type: 'Cadastro',
        reference: adminUser.username,
        description: `Administrador inicial configurado: ${adminUser.name}`,
        responsible: adminUser.name,
      });
      pushAudit(db, adminUser, {
        module: 'Acesso',
        action: 'Configuração Inicial',
        targetType: 'Usuário',
        targetId: adminUser.id,
        targetLabel: `${adminUser.name} (${adminUser.username})`,
        summary: `Administrador inicial configurado (${adminUser.username})`,
      });
      await writeDb(db);
      const token = await createSessionToken(adminUser);
      res.setHeader('Cache-Control', 'no-store');
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user: sanitizeUser(adminUser) });
    })
  );

  api.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const body = (req.body || {}) as { username?: string; password?: string };
      const username = normalizeUsername(body.username);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!username || !password) {
        res.status(400).json({ error: 'Informe o usuário e a senha para entrar.' });
        return;
      }

      const envPass = getEnvAdminPassword();
      if (envPass && username === 'admin') {
        if (!safeEqualText(password, envPass)) {
          res.status(401).json({ error: 'Usuário ou senha inválidos.' });
          return;
        }
        const existingAdmin = (db.authUsers || []).find((u) => u.username === 'admin');
        const adminPreset = getRolePresetConfig('admin');
        const nowIso = new Date().toISOString();
        const adminUser: AuthUserRecord = existingAdmin
          ? {
              ...existingAdmin,
              active: true,
              rolePreset: 'admin',
              allowedTabs: [...adminPreset.allowedTabs],
              actions: { ...adminPreset.actions },
              updatedAt: nowIso,
            }
          : {
              id: `usr-admin-${Date.now()}`,
              name: 'Administrador',
              username: 'admin',
              passwordHash: hashPassword(envPass),
              rolePreset: 'admin',
              allowedTabs: [...adminPreset.allowedTabs],
              actions: { ...adminPreset.actions },
              active: true,
              createdAt: nowIso,
              updatedAt: nowIso,
              createdBy: 'Ambiente',
            };
        if (!existingAdmin) {
          db.authUsers = [adminUser, ...(db.authUsers || [])];
        }
        pushAudit(db, adminUser, {
          module: 'Acesso',
          action: 'Login',
          targetType: 'Sessão',
          targetId: adminUser.id,
          targetLabel: adminUser.username,
          summary: `${adminUser.name} (${adminUser.username}) entrou no sistema`,
        });
        await writeDb(db);
        const token = await createSessionToken(adminUser);
        res.setHeader('Cache-Control', 'no-store');
        setSessionCookie(req, res, token);
        res.json({ token, user: sanitizeUser(adminUser) });
        return;
      }

      const user = (db.authUsers || []).find((u) => u.username === username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ error: 'Usuário ou senha inválidos.' });
        return;
      }
      if (!user.active) {
        res.status(403).json({ error: 'Este login foi desativado pelo administrador.' });
        return;
      }
      pushAudit(db, user, {
        module: 'Acesso',
        action: 'Login',
        targetType: 'Sessão',
        targetId: user.id,
        targetLabel: user.username,
        summary: `${user.name} (${user.username}) entrou no sistema`,
      });
      await writeDb(db);
      const token = await createSessionToken(user);
      res.setHeader('Cache-Control', 'no-store');
      setSessionCookie(req, res, token);
      res.json({ token, user: sanitizeUser(user) });
    })
  );

  api.post('/auth/register', (_req, res) => {
    res.status(403).json({
      error: 'O cadastro na tela inicial foi desativado. Novos logins devem ser criados pelo administrador dentro do sistema.',
    });
  });

  api.post(
    '/auth/logout',
    asyncHandler(async (req, res) => {
      const bearerToken = extractBearerToken(req);
      const cookieToken = extractCookieToken(req);
      if (!bearerToken && cookieToken && !isValidCookieCsrf(req)) {
        res.status(403).json({ error: 'Requisição bloqueada pela proteção CSRF.' });
        return;
      }
      if (bearerToken) {
        await revokeToken(bearerToken);
      }
      if (cookieToken && cookieToken !== bearerToken) {
        await revokeToken(cookieToken);
      }
      res.setHeader('Cache-Control', 'no-store');
      clearSessionCookie(req, res);
      res.json({ ok: true });
    })
  );

  // Middleware de autenticação para todas as rotas protegidas
  api.use(
    asyncHandler(async (req, res, next) => {
      const bearerToken = extractBearerToken(req);
      const cookieToken = extractCookieToken(req);
      const usingCookieAuth = !bearerToken && Boolean(cookieToken);
      const token = bearerToken || cookieToken;
      const parsed = await parseSessionToken(token);

      if (!isAuthRequired()) {
        const db = await readDb();
        if (parsed) {
          const user = (db.authUsers || []).find(
            (u) => u.id === parsed.uid || (parsed.username === 'admin' && u.username === 'admin')
          );
          if (user && user.active) {
            res.locals.authUser = user;
            next();
            return;
          }
        }
        res.locals.authUser = buildOpenAccessAdminUser(db);
        next();
        return;
      }

      if (!parsed) {
        res.status(401).json({ error: 'Sessão expirada ou não autenticada. Faça login novamente.' });
        return;
      }
      if (usingCookieAuth && STATE_CHANGING_METHODS.has(req.method.toUpperCase()) && !isValidCookieCsrf(req)) {
        res.status(403).json({ error: 'Requisição bloqueada pela proteção CSRF.' });
        return;
      }
      const db = await readDb();
      const user = (db.authUsers || []).find(
        (u) => u.id === parsed.uid || (parsed.username === 'admin' && u.username === 'admin')
      );
      if (!user || !user.active) {
        res.status(401).json({ error: 'Usuário inativo ou não encontrado.' });
        return;
      }
      res.locals.authUser = user;
      next();
    })
  );

  const requirePerm = (permKey: keyof UserActionPermissions, errorMsg: string): express.RequestHandler => {
    return (_req, res, next) => {
      const user = res.locals.authUser as AuthUserRecord | undefined;
      if (!user || !user.actions[permKey]) {
        res.status(403).json({ error: errorMsg });
        return;
      }
      next();
    };
  };

  const requireTab = (tabId: NavModule, errorMsg: string): express.RequestHandler => {
    return (_req, res, next) => {
      const user = res.locals.authUser as AuthUserRecord | undefined;
      if (!user || !Array.isArray(user.allowedTabs) || !user.allowedTabs.includes(tabId)) {
        res.status(403).json({ error: errorMsg });
        return;
      }
      next();
    };
  };

  api.get('/auth/me', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = res.locals.authUser as AuthUserRecord;
    res.json({ user: sanitizeUser(user), authDisabled: !isAuthRequired() });
  });

  api.get(
    '/audit',
    requireTab('auditoria', 'Sem permissão para acessar a aba de Auditoria.'),
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const db = await readDb();
      res.json({ auditLogs: db.auditLogs || [] });
    })
  );

  // Gestão de Usuários e Permissões
  api.get(
    '/users',
    requirePerm('canManageUsers', 'Sem permissão para visualizar usuários.'),
    asyncHandler(async (_req, res) => {
      const db = await readDb();
      res.json({ users: (db.authUsers || []).map(sanitizeUser) });
    })
  );

  api.post(
    '/users',
    requirePerm('canManageUsers', 'Sem permissão para cadastrar usuários.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord;
      const body = (req.body || {}) as {
        name?: string;
        username?: string;
        password?: string;
        rolePreset?: UserRolePreset;
        allowedTabs?: NavModule[];
        actions?: Partial<UserActionPermissions>;
      };
      const name = body.name ? String(body.name).trim() : '';
      const username = normalizeUsername(body.username);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!name) {
        res.status(400).json({ error: 'Informe o nome do usuário.' });
        return;
      }
      if (!isValidUsername(username)) {
        res.status(400).json({ error: 'O login deve ter de 3 a 32 caracteres (letras, números, ponto, _ ou -).' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
        return;
      }
      if ((db.authUsers || []).some((u) => u.username === username)) {
        res.status(409).json({ error: `O login "${username}" já está cadastrado.` });
        return;
      }

      const normalizedPerms = sanitizePermissionsInput(
        body.rolePreset || 'operador',
        body.allowedTabs,
        body.actions
      );
      const nowIso = new Date().toISOString();
      const newUser: AuthUserRecord = {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        username,
        passwordHash: hashPassword(password),
        rolePreset: normalizedPerms.rolePreset,
        allowedTabs: normalizedPerms.allowedTabs,
        actions: normalizedPerms.actions,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: actor.name,
      };

      db.authUsers = [newUser, ...(db.authUsers || [])];
      pushHistory(db, {
        type: 'Cadastro',
        reference: newUser.username,
        description: `Login cadastrado pelo administrador (${newUser.name} · Perfil: ${newUser.rolePreset})`,
        responsible: actor.name,
      });
      pushAudit(db, actor, {
        module: 'Usuários',
        action: 'Novo Login',
        targetType: 'Usuário',
        targetId: newUser.id,
        targetLabel: `${newUser.name} (${newUser.username})`,
        summary: `Criado login ${newUser.username} (${newUser.name}) com perfil ${newUser.rolePreset}`,
        changes: [
          { field: 'Perfil', after: newUser.rolePreset },
          { field: 'Abas liberadas', after: newUser.allowedTabs.join(', ') },
        ],
      });
      await writeDb(db);
      res.status(201).json({ users: db.authUsers.map(sanitizeUser) });
    })
  );

  api.put(
    '/users/:id',
    requirePerm('canManageUsers', 'Sem permissão para alterar usuários.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord;
      const authUsers = db.authUsers || [];
      const idx = authUsers.findIndex((u) => u.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      const prev = authUsers[idx];
      const body = (req.body || {}) as {
        name?: string;
        password?: string;
        rolePreset?: UserRolePreset;
        allowedTabs?: NavModule[];
        actions?: Partial<UserActionPermissions>;
        active?: boolean;
      };

      const nextName = body.name !== undefined ? String(body.name).trim() : prev.name;
      if (!nextName) {
        res.status(400).json({ error: 'Nome do usuário não pode ficar vazio.' });
        return;
      }

      let nextPasswordHash = prev.passwordHash;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < 6) {
          res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
          return;
        }
        nextPasswordHash = hashPassword(body.password);
      }

      const normalizedPerms = sanitizePermissionsInput(
        body.rolePreset ?? prev.rolePreset,
        body.allowedTabs ?? prev.allowedTabs,
        body.actions ?? prev.actions
      );
      const nextActive = body.active !== undefined ? Boolean(body.active) : prev.active;

      const otherActiveAdmins = authUsers.filter(
        (u) => u.id !== prev.id && u.active && u.actions.canManageUsers
      );
      if (otherActiveAdmins.length === 0 && (!nextActive || !normalizedPerms.actions.canManageUsers)) {
        res.status(400).json({
          error: 'É necessário manter ao menos um administrador ativo com acesso de gestão de usuários.',
        });
        return;
      }

      const updated: AuthUserRecord = {
        ...prev,
        name: nextName,
        passwordHash: nextPasswordHash,
        rolePreset: normalizedPerms.rolePreset,
        allowedTabs: normalizedPerms.allowedTabs,
        actions: normalizedPerms.actions,
        active: nextActive,
        updatedAt: new Date().toISOString(),
      };
      authUsers[idx] = updated;
      db.authUsers = authUsers;
      const userChanges: AuditFieldChange[] = [
        { field: 'Nome', before: prev.name, after: updated.name },
        { field: 'Perfil', before: prev.rolePreset, after: updated.rolePreset },
        { field: 'Situação', before: prev.active ? 'Ativo' : 'Desativado', after: updated.active ? 'Ativo' : 'Desativado' },
        { field: 'Abas liberadas', before: prev.allowedTabs.join(', '), after: updated.allowedTabs.join(', ') },
        {
          field: 'Permissões',
          before: Object.entries(prev.actions)
            .filter(([, v]) => Boolean(v))
            .map(([k]) => k)
            .join(', '),
          after: Object.entries(updated.actions)
            .filter(([, v]) => Boolean(v))
            .map(([k]) => k)
            .join(', '),
        },
      ];
      if (typeof body.password === 'string' && body.password.length > 0) {
        userChanges.push({ field: 'Senha', before: 'Alterada', after: 'Nova senha definida' });
      }
      pushHistory(db, {
        type: 'Cadastro',
        reference: updated.username,
        description: `Permissões atualizadas (${updated.name} · ${updated.rolePreset} · ${
          updated.active ? 'Ativo' : 'Desativado'
        })`,
        responsible: actor.name,
      });
      pushAudit(db, actor, {
        module: 'Usuários',
        action: 'Edição de Login e Permissões',
        targetType: 'Usuário',
        targetId: updated.id,
        targetLabel: `${updated.name} (${updated.username})`,
        summary: `Login ${updated.username} atualizado (${updated.rolePreset} · ${updated.active ? 'Ativo' : 'Desativado'})`,
        changes: userChanges,
      });
      await writeDb(db);
      res.json({
        users: db.authUsers.map(sanitizeUser),
        currentUser: updated.id === actor.id ? sanitizeUser(updated) : undefined,
      });
    })
  );

  api.delete(
    '/users/:id',
    requirePerm('canManageUsers', 'Sem permissão para excluir usuários.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord;
      const authUsers = db.authUsers || [];
      const target = authUsers.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      if (target.id === actor.id) {
        res.status(400).json({ error: 'Você não pode excluir o próprio login atualmente conectado.' });
        return;
      }
      const remainingActiveAdmins = authUsers.filter(
        (u) => u.id !== target.id && u.active && u.actions.canManageUsers
      );
      if (remainingActiveAdmins.length === 0) {
        res.status(400).json({ error: 'Não é possível remover o único administrador ativo.' });
        return;
      }
      db.authUsers = authUsers.filter((u) => u.id !== target.id);
      pushHistory(db, {
        type: 'Cadastro',
        reference: target.username,
        description: `Login removido: ${target.name}`,
        responsible: actor.name,
      });
      pushAudit(db, actor, {
        module: 'Usuários',
        action: 'Exclusão de Login',
        targetType: 'Usuário',
        targetId: target.id,
        targetLabel: `${target.name} (${target.username})`,
        summary: `Login removido: ${target.name} (${target.username})`,
      });
      await writeDb(db);
      res.json({ users: db.authUsers.map(sanitizeUser) });
    })
  );

  api.get(
    '/state',
    asyncHandler(async (_req, res) => {
      const db = await readDb();
      res.json(sanitizeDbForClient(db));
    })
  );

  // Simulação Mensal (01/11 a 13/12) e Restauração
  api.post(
    '/simulation/apply',
    asyncHandler(async (_req, res) => {
      const actor = res.locals.authUser as AuthUserRecord;
      if (!actor.actions.canSaveAndReset && !actor.actions.canOperateMachines) {
        res.status(403).json({ error: 'Sem permissão para carregar simulação de produção.' });
        return;
      }
      const db = await readDb();
      if (!db.simulationStatus?.active) {
        db.simulationBackup = createSimulationBackupSnapshot(db);
      }
      applyMonthlySimulationToDb(db);
      pushAudit(db, actor, {
        module: 'Controle de Produção',
        action: 'Carga de Simulação',
        targetType: 'Simulação',
        targetLabel: SIMULATION_RANGE_LABEL,
        summary: `Simulação mensal carregada (${SIMULATION_RANGE_LABEL} · 20 máquinas × 4 postos)`,
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/simulation/restore',
    asyncHandler(async (req, res) => {
      const actor = res.locals.authUser as AuthUserRecord;
      if (!actor.actions.canSaveAndReset && !actor.actions.canOperateMachines) {
        res.status(403).json({ error: 'Sem permissão para restaurar ou limpar a simulação.' });
        return;
      }
      const db = await readDb();
      const body = (req.body || {}) as { mode?: 'restore' | 'clear' };
      const mode = body.mode === 'clear' ? 'clear' : 'restore';

      if (mode === 'restore' && db.simulationBackup) {
        restoreSimulationBackupSnapshot(db, db.simulationBackup);
        db.simulationBackup = null;
      } else {
        const cleanSeed = createBaseSeedData();
        restoreSimulationBackupSnapshot(db, createSimulationBackupSnapshot(cleanSeed));
        db.simulationBackup = null;
      }

      db.simulationInitialized = true;
      db.simulationStatus = { active: false, hasBackup: false };

      pushAudit(db, actor, {
        module: 'Controle de Produção',
        action: mode === 'restore' ? 'Restauração de Dados' : 'Limpeza de Simulação',
        targetType: 'Simulação',
        targetLabel: SIMULATION_RANGE_LABEL,
        summary:
          mode === 'restore'
            ? 'Dados anteriores à simulação restaurados'
            : 'Dados simulados limpos para estado inicial',
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Produtos
  api.post(
    '/products',
    requirePerm('canManageCatalogs', 'Sem permissão para cadastrar produtos.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const body = req.body as Partial<Product>;
      const name = body.name ? String(body.name).trim() : '';
      if (!name) {
        res.status(400).json({ error: 'Nome do produto é obrigatório.' });
        return;
      }
      const parsedGoal = body.dailyGoal !== undefined ? Number(body.dailyGoal) : 3300;
      if (!Number.isFinite(parsedGoal) || parsedGoal <= 0) {
        res.status(400).json({ error: 'Informe uma meta diária padrão maior que zero.' });
        return;
      }
      const dailyGoal = Math.round(parsedGoal);
      const unit = (body.unit ? String(body.unit).trim() : '') || 'un';
      const notes = body.notes ? String(body.notes).trim() : undefined;
      const autoCode = `PRD-${String(db.products.length + 1).padStart(3, '0')}`;
      const product: Product = {
        id: `prod-${Date.now()}`,
        code: body.code ? String(body.code).trim().toUpperCase() : autoCode,
        name,
        category: body.category || 'Geral',
        unit,
        dailyGoal,
        unitCost: Number(body.unitCost) || 0,
        salePrice: Number(body.salePrice) || 0,
        stockQty: Number(body.stockQty) || 0,
        minStock: Number(body.minStock) || 0,
        location: body.location?.trim() || 'Linha A',
        rawMaterialId: body.rawMaterialId || undefined,
        rawMaterialPerUnit: body.rawMaterialPerUnit ? Number(body.rawMaterialPerUnit) : undefined,
        notes,
        updatedAt: new Date().toISOString(),
      };
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      db.products.unshift(product);
      pushHistory(db, {
        type: 'Cadastro',
        reference: product.code,
        description: `Produto cadastrado: ${product.name} · Meta padrão ${dailyGoal} ${unit}/dia${
          product.notes ? ` (${product.notes})` : ''
        }`,
        responsible: actor?.name || 'PCP Surgitextil',
      });
      pushAudit(db, actor, {
        module: 'Produtos',
        action: 'Cadastro de Produto',
        targetType: 'Produto',
        targetId: product.id,
        targetLabel: `${product.code} · ${product.name}`,
        summary: `Produto cadastrado: ${product.name} (Meta ${dailyGoal} ${unit}/dia)`,
      });
      await writeDb(db);
      res.status(201).json(sanitizeDbForClient(db));
    })
  );

  api.put(
    '/products/:id',
    requirePerm('canManageCatalogs', 'Sem permissão para editar produtos.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const idx = db.products.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      const prev = db.products[idx];
      const body = req.body as Partial<Product>;
      const nextName = body.name !== undefined ? String(body.name).trim() : prev.name;
      if (!nextName) {
        res.status(400).json({ error: 'Nome do produto é obrigatório.' });
        return;
      }
      const parsedGoal = body.dailyGoal !== undefined ? Number(body.dailyGoal) : prev.dailyGoal || 3300;
      if (!Number.isFinite(parsedGoal) || parsedGoal <= 0) {
        res.status(400).json({ error: 'Informe uma meta diária padrão maior que zero.' });
        return;
      }
      const nextGoal = Math.round(parsedGoal);
      const nextUnit = body.unit !== undefined ? String(body.unit).trim() || prev.unit || 'un' : prev.unit || 'un';
      const updated: Product = {
        ...prev,
        ...body,
        id: prev.id,
        code: body.code !== undefined ? String(body.code).trim().toUpperCase() : prev.code,
        name: nextName,
        unit: nextUnit,
        dailyGoal: nextGoal,
        unitCost: body.unitCost !== undefined ? Number(body.unitCost) : prev.unitCost,
        salePrice: body.salePrice !== undefined ? Number(body.salePrice) : prev.salePrice,
        stockQty: body.stockQty !== undefined ? Number(body.stockQty) : prev.stockQty,
        minStock: body.minStock !== undefined ? Number(body.minStock) : prev.minStock,
        rawMaterialId: body.rawMaterialId !== undefined ? body.rawMaterialId || undefined : prev.rawMaterialId,
        rawMaterialPerUnit:
          body.rawMaterialPerUnit !== undefined ? Number(body.rawMaterialPerUnit) || undefined : prev.rawMaterialPerUnit,
        notes: body.notes !== undefined ? String(body.notes).trim() || undefined : prev.notes,
        updatedAt: new Date().toISOString(),
      };
      db.products[idx] = updated;

      for (const machine of db.machines) {
        if (machine.productId === updated.id) {
          machine.materialName = updated.name;
          machine.unitLabel = updated.unit;
        }
      }

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushAudit(db, actor, {
        module: 'Produtos',
        action: 'Edição de Produto',
        targetType: 'Produto',
        targetId: updated.id,
        targetLabel: `${updated.code} · ${updated.name}`,
        summary: `Produto atualizado: ${updated.name}`,
        changes: [
          { field: 'Código', before: prev.code, after: updated.code },
          { field: 'Nome', before: prev.name, after: updated.name },
          { field: 'Meta diária', before: String(prev.dailyGoal || 3300), after: String(updated.dailyGoal || 3300) },
          { field: 'Unidade', before: prev.unit, after: updated.unit },
          { field: 'Observações', before: prev.notes || '—', after: updated.notes || '—' },
        ],
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.delete(
    '/products/:id',
    requirePerm('canDeleteRecords', 'Sem permissão para excluir produtos.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const prod = db.products.find((p) => p.id === req.params.id);
      if (!prod) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      db.products = db.products.filter((p) => p.id !== req.params.id);
      for (const machine of db.machines) {
        if (machine.productId === prod.id) {
          machine.productId = undefined;
        }
      }
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushHistory(db, {
        type: 'Cadastro',
        reference: prod.code,
        description: `Produto removido do catálogo: ${prod.name}`,
        responsible: actor?.name || 'PCP Surgitextil',
      });
      pushAudit(db, actor, {
        module: 'Produtos',
        action: 'Exclusão de Produto',
        targetType: 'Produto',
        targetId: prod.id,
        targetLabel: `${prod.code} · ${prod.name}`,
        summary: `Produto removido do catálogo: ${prod.name}`,
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Matéria-prima
  api.post(
    '/materials',
    requirePerm('canManageCatalogs', 'Sem permissão para cadastrar matérias-primas.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const body = req.body as Partial<RawMaterial>;
      const name = body.name?.trim();
      if (!name) {
        res.status(400).json({ error: 'Informe o nome do produto.' });
        return;
      }
      const nextIdx = db.rawMaterials.length + 1;
      const autoCode = `MP-${String(nextIdx).padStart(3, '0')}`;
      const material: RawMaterial = {
        id: `mp-${Date.now()}`,
        code: body.code?.trim().toUpperCase() || autoCode,
        name,
        category: body.category || 'Fios',
        unit: body.unit || 'kg',
        stockQty: Number(body.stockQty) || 0,
        minStock: Number(body.minStock) || 0,
        unitCost: Number(body.unitCost) || 0,
        supplier: body.supplier?.trim() || '',
        batchCode: body.batchCode?.trim() || '',
        location: body.location?.trim() || '',
        updatedAt: new Date().toISOString(),
      };
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      db.rawMaterials.unshift(material);
      pushHistory(db, {
        type: 'Cadastro',
        reference: material.code,
        description: `Matéria-prima cadastrada: ${material.name}`,
        responsible: actor?.name || 'PCP Surgitextil',
      });
      pushAudit(db, actor, {
        module: 'Matéria-Prima',
        action: 'Cadastro',
        targetType: 'Matéria-Prima',
        targetId: material.id,
        targetLabel: `${material.code} · ${material.name}`,
        summary: `Matéria-prima cadastrada: ${material.name}`,
      });
      await writeDb(db);
      res.status(201).json(sanitizeDbForClient(db));
    })
  );

  api.delete(
    '/materials/:id',
    requirePerm('canDeleteRecords', 'Sem permissão para excluir matérias-primas.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const mat = db.rawMaterials.find((m) => m.id === req.params.id);
      if (!mat) {
        res.status(404).json({ error: 'Matéria-prima não encontrada.' });
        return;
      }
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      db.rawMaterials = db.rawMaterials.filter((m) => m.id !== req.params.id);
      pushHistory(db, {
        type: 'Cadastro',
        reference: mat.code,
        description: `Matéria-prima removida: ${mat.name}`,
        responsible: actor?.name || 'PCP Surgitextil',
      });
      pushAudit(db, actor, {
        module: 'Matéria-Prima',
        action: 'Exclusão',
        targetType: 'Matéria-Prima',
        targetId: mat.id,
        targetLabel: `${mat.code} · ${mat.name}`,
        summary: `Matéria-prima removida: ${mat.name}`,
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/materials/:id/movement',
    requirePerm('canManageCatalogs', 'Sem permissão para movimentar estoque.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const idx = db.rawMaterials.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Matéria-prima não encontrada.' });
        return;
      }
      const { movementType, quantity, batchCode, notes, responsible } = req.body as {
        movementType: 'entrada' | 'saida';
        quantity: number;
        batchCode?: string;
        notes?: string;
        responsible?: string;
      };
      const qty = Number(quantity);
      if (!qty || qty <= 0) {
        res.status(400).json({ error: 'Quantidade deve ser maior que zero.' });
        return;
      }
      const mat = db.rawMaterials[idx];
      if (movementType === 'saida' && mat.stockQty < qty) {
        res.status(400).json({ error: `Saldo insuficiente. Disponível: ${mat.stockQty} ${mat.unit}.` });
        return;
      }
      const newQty = movementType === 'entrada' ? mat.stockQty + qty : mat.stockQty - qty;
      db.rawMaterials[idx] = {
        ...mat,
        stockQty: Number(newQty.toFixed(2)),
        batchCode: batchCode?.trim() ? batchCode.trim() : mat.batchCode,
        updatedAt: new Date().toISOString(),
      };

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushHistory(db, {
        type: movementType === 'entrada' ? 'Entrada Matéria-Prima' : 'Saída Matéria-Prima',
        reference: mat.code,
        description:
          movementType === 'entrada'
            ? `Entrada de ${qty} ${mat.unit} de ${mat.name}${batchCode ? ` (Lote ${batchCode})` : ''}${notes ? ` · ${notes}` : ''}`
            : `Saída de ${qty} ${mat.unit} de ${mat.name}${notes ? ` · ${notes}` : ''}`,
        quantityDelta: movementType === 'entrada' ? qty : -qty,
        unit: mat.unit,
        responsible: responsible?.trim() || actor?.name || 'Almoxarifado Central',
      });
      pushAudit(db, actor, {
        module: 'Matéria-Prima',
        action: movementType === 'entrada' ? 'Entrada Estoque' : 'Saída Estoque',
        targetType: 'Matéria-Prima',
        targetId: mat.id,
        targetLabel: `${mat.code} · ${mat.name}`,
        summary: `${movementType === 'entrada' ? 'Entrada' : 'Saída'} de ${qty} ${mat.unit} (${mat.name})`,
        changes: [{ field: 'Saldo', before: `${mat.stockQty} ${mat.unit}`, after: `${newQty.toFixed(2)} ${mat.unit}` }],
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Funcionários
  api.post(
    '/employees',
    requirePerm('canManageCatalogs', 'Sem permissão para cadastrar funcionários.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      const body = req.body as Partial<Employee>;
      const name = body.name?.trim();
      const role = body.role?.trim();
      const sector = body.sector?.trim();
      if (!name || !role || !sector) {
        res.status(400).json({ error: 'Nome, cargo e setor são obrigatórios.' });
        return;
      }
      const photoValidation = sanitizeEmployeePhotoUrl(body.photoUrl);
      if (!photoValidation.ok) {
        res.status(400).json({ error: photoValidation.error });
        return;
      }
      const workSideValidation = sanitizeEmployeeWorkSide(body.workSide, 'Ambos');
      if (!workSideValidation.ok) {
        res.status(400).json({ error: workSideValidation.error });
        return;
      }
      const employee: Employee = {
        id: `emp-${Date.now()}`,
        badge: body.badge?.trim().toUpperCase() || `SUG-${String(db.employees.length + 60).padStart(3, '0')}`,
        name,
        role,
        sector,
        status: body.status || 'Ativo',
        workSide: workSideValidation.value,
        photoUrl: photoValidation.value,
      };
      db.employees.unshift(employee);
      pushHistory(db, {
        type: 'Cadastro',
        reference: employee.badge,
        description: `Funcionário cadastrado: ${employee.name} (${employee.role} · ${employee.sector} · Lado: ${employee.workSide})`,
        responsible: actor?.name || 'RH / Supervisão',
      });
      pushAudit(db, actor, {
        module: 'Funcionários',
        action: 'Cadastro de Funcionário',
        targetType: 'Funcionário',
        targetId: employee.id,
        targetLabel: `${employee.name} (${employee.badge})`,
        summary: `Funcionário cadastrado: ${employee.name} · ${employee.role} · ${employee.sector} · Lado ${employee.workSide}${
          employee.photoUrl ? ' (com foto)' : ''
        }`,
      });
      await writeDb(db);
      res.status(201).json(sanitizeDbForClient(db));
    })
  );

  api.put(
    '/employees/:id',
    requirePerm('canManageCatalogs', 'Sem permissão para editar funcionários.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      const idx = db.employees.findIndex((e) => e.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Funcionário não encontrado.' });
        return;
      }
      const prev = db.employees[idx];
      const body = req.body as Partial<Employee>;
      const nextName = body.name !== undefined ? String(body.name).trim() : prev.name;
      const nextRole = body.role !== undefined ? String(body.role).trim() : prev.role;
      const nextSector = body.sector !== undefined ? String(body.sector).trim() : prev.sector;
      if (!nextName || !nextRole || !nextSector) {
        res.status(400).json({ error: 'Nome, cargo e setor são obrigatórios.' });
        return;
      }
      let nextPhotoUrl = prev.photoUrl;
      if (body.photoUrl !== undefined) {
        const photoValidation = sanitizeEmployeePhotoUrl(body.photoUrl);
        if (!photoValidation.ok) {
          res.status(400).json({ error: photoValidation.error });
          return;
        }
        nextPhotoUrl = photoValidation.value;
      }
      let nextWorkSide: EmployeeWorkSide = prev.workSide || 'Ambos';
      if (body.workSide !== undefined) {
        const workSideValidation = sanitizeEmployeeWorkSide(body.workSide, prev.workSide || 'Ambos');
        if (!workSideValidation.ok) {
          res.status(400).json({ error: workSideValidation.error });
          return;
        }
        nextWorkSide = workSideValidation.value;
      }
      if (nextWorkSide !== 'Ambos') {
        for (const m of db.machines) {
          const conflictingSlot = m.coladores.find(
            (slot) =>
              slot.operatorId === prev.id &&
              ((slot.label === 'Colador Esquerda' && nextWorkSide === 'Direito') ||
                (slot.label === 'Colador Direita' && nextWorkSide === 'Esquerdo'))
          );
          if (conflictingSlot) {
            res.status(400).json({
              error: `${prev.name} está alocado(a) como ${conflictingSlot.label} na ${m.name} (${m.code}). Libere ou troque o posto antes de alterar para Lado ${nextWorkSide}.`,
            });
            return;
          }
        }
      }
      const nextBadge =
        body.badge !== undefined ? String(body.badge).trim().toUpperCase() || prev.badge : prev.badge;
      const nextStatus = body.status !== undefined ? body.status : prev.status;

      const updated: Employee = {
        ...prev,
        id: prev.id,
        badge: nextBadge,
        name: nextName,
        role: nextRole,
        sector: nextSector,
        status: nextStatus,
        workSide: nextWorkSide,
        photoUrl: nextPhotoUrl,
      };
      db.employees[idx] = updated;

      const empChanges: AuditFieldChange[] = [
        { field: 'Matrícula', before: prev.badge, after: updated.badge },
        { field: 'Nome', before: prev.name, after: updated.name },
        { field: 'Cargo', before: prev.role, after: updated.role },
        { field: 'Setor', before: prev.sector, after: updated.sector },
        { field: 'Lado', before: prev.workSide || 'Ambos', after: updated.workSide || 'Ambos' },
        { field: 'Situação', before: prev.status, after: updated.status },
      ];
      if ((prev.photoUrl || '') !== (updated.photoUrl || '')) {
        empChanges.push({
          field: 'Foto',
          before: prev.photoUrl ? 'Com foto' : 'Sem foto',
          after: updated.photoUrl ? 'Com foto atualizada' : 'Foto removida',
        });
      }

      pushAudit(db, actor, {
        module: 'Funcionários',
        action: 'Edição de Funcionário',
        targetType: 'Funcionário',
        targetId: updated.id,
        targetLabel: `${updated.name} (${updated.badge})`,
        summary: `Dados atualizados de ${updated.name} (${updated.badge})`,
        changes: empChanges,
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/employees/:id/warnings',
    requirePerm('canManageWarnings', 'Sem permissão para registrar advertências em funcionários.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord;
      const emp = db.employees.find((e) => e.id === req.params.id);
      if (!emp) {
        res.status(404).json({ error: 'Funcionário não encontrado.' });
        return;
      }
      const body = (req.body || {}) as {
        type?: EmployeeWarningType;
        date?: string;
        reason?: string;
      };
      const allowedTypes = new Set<EmployeeWarningType>(['Verbal', 'Escrita', 'Suspensão']);
      if (!body.type || !allowedTypes.has(body.type)) {
        res.status(400).json({ error: 'Selecione o tipo de advertência: Verbal, Escrita ou Suspensão.' });
        return;
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (reason.length < 3) {
        res.status(400).json({ error: 'Informe o motivo detalhado da advertência.' });
        return;
      }
      const dateStr =
        typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
          ? body.date.trim()
          : new Date().toISOString().slice(0, 10);

      if (!Array.isArray(db.employeeWarnings)) {
        db.employeeWarnings = [];
      }
      const warning: EmployeeWarning = {
        id: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        employeeId: emp.id,
        employeeBadge: emp.badge,
        employeeName: emp.name,
        type: body.type,
        date: dateStr,
        reason,
        appliedByUserId: actor.id,
        appliedByUsername: actor.username,
        appliedByName: actor.name,
        createdAt: new Date().toISOString(),
      };
      db.employeeWarnings.unshift(warning);

      pushHistory(db, {
        type: 'Cadastro',
        reference: emp.badge,
        description: `Advertência (${warning.type}) aplicada a ${emp.name} em ${warning.date}: ${warning.reason}`,
        responsible: actor.name,
      });
      pushAudit(db, actor, {
        module: 'Advertências',
        action: `Advertência ${warning.type}`,
        targetType: 'Funcionário',
        targetId: emp.id,
        targetLabel: `${emp.name} (${emp.badge})`,
        summary: `Advertência ${warning.type} registrada para ${emp.name} (${warning.date}): ${warning.reason}`,
        changes: [
          { field: 'Tipo', after: warning.type },
          { field: 'Data', after: warning.date },
          { field: 'Motivo', after: warning.reason },
        ],
      });

      await writeDb(db);
      res.status(201).json(sanitizeDbForClient(db));
    })
  );

  api.delete(
    '/employees/:employeeId/warnings/:warningId',
    requirePerm('canDeleteRecords', 'Sem permissão para excluir advertências.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const actor = res.locals.authUser as AuthUserRecord;
      if (!actor.actions.canManageWarnings && !actor.actions.canManageUsers) {
        res.status(403).json({ error: 'Sem permissão para gerenciar advertências.' });
        return;
      }
      const warnings = db.employeeWarnings || [];
      const target = warnings.find(
        (w) => w.id === req.params.warningId && w.employeeId === req.params.employeeId
      );
      if (!target) {
        res.status(404).json({ error: 'Registro de advertência não encontrado.' });
        return;
      }
      db.employeeWarnings = warnings.filter((w) => w.id !== target.id);
      pushAudit(db, actor, {
        module: 'Advertências',
        action: 'Exclusão de Advertência',
        targetType: 'Funcionário',
        targetId: target.employeeId,
        targetLabel: `${target.employeeName} (${target.employeeBadge})`,
        summary: `Advertência ${target.type} (${target.date}) removida de ${target.employeeName}`,
        changes: [
          { field: 'Tipo', before: target.type },
          { field: 'Motivo', before: target.reason },
        ],
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Ordens de produção
  api.post(
    '/orders',
    requirePerm('canOperateMachines', 'Sem permissão para criar ordens de produção.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const body = req.body as Partial<ProductionOrder>;
      const product = db.products.find((p) => p.id === body.productId);
      const employee = body.employeeId ? db.employees.find((e) => e.id === body.employeeId) : undefined;
      if (!product || !body.plannedQty || Number(body.plannedQty) <= 0) {
        res.status(400).json({ error: 'Produto e quantidade planejada válidos são obrigatórios.' });
        return;
      }

      const planned = Number(body.plannedQty);
      const nextNum = 101 + db.orders.length;
      const opNumber =
        body.opNumber?.trim().toUpperCase() || `OP-${new Date().getFullYear()}-${String(nextNum).padStart(4, '0')}`;
      const order: ProductionOrder = {
        id: `op-${Date.now()}`,
        opNumber,
        productId: product.id,
        productName: product.name,
        productCode: product.code,
        unit: product.unit,
        plannedQty: planned,
        producedQty: 0,
        status: body.status || 'Pendente',
        priority: body.priority || 'Normal',
        employeeId: employee?.id || '',
        employeeName: employee?.name || 'PCP Surgitextil',
        sector: body.sector?.trim() || employee?.sector || 'Produção',
        machine: body.machine?.trim() || 'Produção Geral',
        startDate: body.startDate || new Date().toISOString().slice(0, 10),
        dueDate: body.dueDate || new Date().toISOString().slice(0, 10),
        notes: body.notes?.trim() || '',
        createdAt: new Date().toISOString(),
      };
      db.orders.unshift(order);

      pushHistory(db, {
        type: 'Ordem de Produção',
        reference: order.opNumber,
        description: `Ordem criada: ${order.plannedQty} ${order.unit} de ${order.productName}`,
        quantityDelta: order.plannedQty,
        unit: order.unit,
        responsible: order.employeeName,
      });
      await writeDb(db);
      res.status(201).json(sanitizeDbForClient(db));
    })
  );

  api.put(
    '/orders/:id/status',
    requirePerm('canOperateMachines', 'Sem permissão para alterar status da ordem.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const idx = db.orders.findIndex((o) => o.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Ordem não encontrada.' });
        return;
      }
      const { status } = req.body as { status: OrderStatus };
      const order = db.orders[idx];
      const prevStatus = order.status;
      order.status = status;
      if (status === 'Concluído' && prevStatus !== 'Concluído') {
        order.completedAt = new Date().toISOString();
      }
      pushHistory(db, {
        type: 'Ordem de Produção',
        reference: order.opNumber,
        description: `Status da ${order.opNumber} alterado de "${prevStatus}" para "${status}"`,
        responsible: order.employeeName,
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/orders/:id/produce',
    requirePerm('canProduce', 'Sem permissão para apontar produção em ordens.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const orderIdx = db.orders.findIndex((o) => o.id === req.params.id);
      if (orderIdx === -1) {
        res.status(404).json({ error: 'Ordem de produção não encontrada.' });
        return;
      }
      const { quantity, employeeId, lotCode, date, markCompleted, consumeRawMaterial, notes } = req.body as {
        quantity: number;
        employeeId?: string;
        lotCode?: string;
        date?: string;
        markCompleted?: boolean;
        consumeRawMaterial?: boolean;
        notes?: string;
      };
      const qty = Number(quantity);
      if (!qty || qty <= 0) {
        res.status(400).json({ error: 'Quantidade produzida deve ser maior que zero.' });
        return;
      }
      const lot = lotCode?.trim();
      if (!lot) {
        res.status(400).json({ error: 'Informe o lote da quantidade produzida.' });
        return;
      }

      const order = db.orders[orderIdx];
      const emp = db.employees.find((e) => e.id === (employeeId || order.employeeId)) || {
        id: order.employeeId,
        name: order.employeeName,
      };

      order.producedQty = Number((order.producedQty + qty).toFixed(2));
      if (markCompleted || order.producedQty >= order.plannedQty) {
        order.status = 'Concluído';
        order.completedAt = new Date().toISOString();
      } else if (order.status === 'Pendente') {
        order.status = 'Em Produção';
      }

      const prodIdx = db.products.findIndex((p) => p.id === order.productId);
      if (
        prodIdx !== -1 &&
        consumeRawMaterial &&
        db.products[prodIdx].rawMaterialId &&
        db.products[prodIdx].rawMaterialPerUnit
      ) {
        const mpIdx = db.rawMaterials.findIndex((m) => m.id === db.products[prodIdx].rawMaterialId);
        if (mpIdx !== -1) {
          const consumed = Number((qty * (db.products[prodIdx].rawMaterialPerUnit || 0)).toFixed(2));
          if (consumed > 0) {
            db.rawMaterials[mpIdx].stockQty = Math.max(
              0,
              Number((db.rawMaterials[mpIdx].stockQty - consumed).toFixed(2))
            );
            db.rawMaterials[mpIdx].updatedAt = new Date().toISOString();
            pushHistory(db, {
              type: 'Saída Matéria-Prima',
              reference: db.rawMaterials[mpIdx].code,
              description: `Consumo automático na ${order.opNumber}: ${consumed} ${db.rawMaterials[mpIdx].unit} de ${db.rawMaterials[mpIdx].name}`,
              quantityDelta: -consumed,
              unit: db.rawMaterials[mpIdx].unit,
              responsible: emp.name,
            });
          }
        }
      }

      const log: ProductionLog = {
        id: `log-${Date.now()}`,
        orderId: order.id,
        opNumber: order.opNumber,
        productId: order.productId,
        productName: order.productName,
        employeeId: emp.id,
        employeeName: emp.name,
        quantity: qty,
        lotCode: lot,
        date: date || new Date().toISOString().slice(0, 10),
        machineCode: order.machine,
        notes: notes?.trim() || '',
        createdAt: new Date().toISOString(),
      };
      db.productionLogs.unshift(log);

      pushHistory(db, {
        type: 'Apontamento',
        reference: order.opNumber,
        description: `Apontamento de ${qty} ${order.unit} de ${order.productName} (Lote ${lot})`,
        quantityDelta: qty,
        unit: order.unit,
        responsible: emp.name,
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.delete(
    '/orders/:id',
    requirePerm('canDeleteRecords', 'Sem permissão para excluir ordens.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Ordem não encontrada.' });
        return;
      }
      db.orders = db.orders.filter((o) => o.id !== req.params.id);
      pushHistory(db, {
        type: 'Ordem de Produção',
        reference: order.opNumber,
        description: `Ordem de produção removida: ${order.opNumber} (${order.productName})`,
        responsible: (res.locals.authUser as AuthUserRecord | undefined)?.name || 'PCP Surgitextil',
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Máquinas
  api.put(
    '/machines/:machineId',
    requirePerm('canOperateMachines', 'Sem permissão para configurar ou alterar status de máquinas.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const mIdx = db.machines.findIndex((m) => m.id === req.params.machineId);
      if (mIdx === -1) {
        res.status(404).json({ error: 'Máquina não encontrada.' });
        return;
      }
      const machine = db.machines[mIdx];
      const body = req.body as Partial<MachineUnit>;

      const resolveSlot = (incoming: MachineOperatorSlot, existing: MachineOperatorSlot): MachineOperatorSlot => {
        if (!incoming.operatorId) {
          return {
            ...existing,
            operatorId: '',
            operatorName: '',
          };
        }
        const emp = db.employees.find((e) => e.id === incoming.operatorId);
        if (!emp) {
          return {
            ...existing,
            operatorId: '',
            operatorName: '',
          };
        }
        return {
          ...existing,
          operatorId: emp.id,
          operatorName: emp.name,
        };
      };

      const nextStatus = body.status || machine.status;
      const incomingReason = typeof body.statusReason === 'string' ? body.statusReason.trim() : undefined;
      if (nextStatus === 'Manutenção' && body.status === 'Manutenção' && incomingReason !== undefined && !incomingReason) {
        res.status(400).json({ error: 'Informe o motivo da manutenção.' });
        return;
      }
      const nextStatusReason =
        nextStatus === 'Manutenção'
          ? incomingReason !== undefined
            ? incomingReason
            : machine.statusReason
          : undefined;
      const statusChanged = nextStatus !== machine.status || nextStatusReason !== machine.statusReason;

      const incomingProductId =
        body.productId !== undefined ? (body.productId ? String(body.productId).trim() : '') : undefined;
      const linkedProduct = incomingProductId
        ? db.products.find((p) => p.id === incomingProductId)
        : undefined;
      if (incomingProductId && !linkedProduct) {
        res.status(400).json({ error: 'Produto selecionado não foi encontrado no catálogo.' });
        return;
      }

      let nextProductId = machine.productId;
      let nextUnitLabel = machine.unitLabel;
      if (linkedProduct) {
        nextProductId = linkedProduct.id;
        nextUnitLabel =
          body.unitLabel !== undefined ? String(body.unitLabel).trim() || linkedProduct.unit : linkedProduct.unit;
      } else if (incomingProductId === '') {
        nextProductId = undefined;
        nextUnitLabel = body.unitLabel !== undefined ? String(body.unitLabel).trim() || undefined : undefined;
      } else if (
        body.materialName !== undefined &&
        body.materialName.trim() !== (machine.materialName || '').trim()
      ) {
        nextProductId = undefined;
        nextUnitLabel = body.unitLabel !== undefined ? String(body.unitLabel).trim() || undefined : undefined;
      } else if (body.unitLabel !== undefined) {
        nextUnitLabel = String(body.unitLabel).trim() || undefined;
      }

      const nextMaterialName = linkedProduct
        ? linkedProduct.name
        : body.materialName !== undefined
        ? body.materialName.trim() || machine.materialName || 'Material Padrão'
        : machine.materialName || 'Material Padrão';

      const parsedGoal =
        body.dailyGoal !== undefined
          ? Number(body.dailyGoal)
          : linkedProduct && incomingProductId !== machine.productId
          ? linkedProduct.dailyGoal
          : machine.dailyGoal;
      const nextDailyGoal =
        parsedGoal && parsedGoal > 0 ? Math.round(parsedGoal) : linkedProduct?.dailyGoal || machine.dailyGoal || 3300;

      const nextColadores: [MachineOperatorSlot, MachineOperatorSlot] = body.coladores
        ? [resolveSlot(body.coladores[0], machine.coladores[0]), resolveSlot(body.coladores[1], machine.coladores[1])]
        : machine.coladores;
      const nextArremates: [MachineOperatorSlot, MachineOperatorSlot] = body.arremates
        ? [resolveSlot(body.arremates[0], machine.arremates[0]), resolveSlot(body.arremates[1], machine.arremates[1])]
        : machine.arremates;

      if (nextStatus === 'Em Operação' && !hasAnyOperator({ coladores: nextColadores, arremates: nextArremates })) {
        res.status(400).json({ error: 'Escale ao menos um operador antes de colocar a máquina em operação.' });
        return;
      }

      const allNextSlots = [...nextColadores, ...nextArremates];
      const seenIds = new Set<string>();
      for (const slot of allNextSlots) {
        if (!slot.operatorId) continue;
        if (seenIds.has(slot.operatorId)) {
          res.status(400).json({
            error: `${slot.operatorName} não pode ocupar mais de um posto na mesma máquina.`,
          });
          return;
        }
        seenIds.add(slot.operatorId);
      }

      for (const slot of allNextSlots) {
        if (!slot.operatorId) continue;
        const otherMachine = db.machines.find(
          (m) =>
            m.id !== machine.id &&
            [...m.coladores, ...m.arremates].some((otherSlot) => otherSlot.operatorId === slot.operatorId)
        );
        if (otherMachine) {
          res.status(400).json({
            error: `${slot.operatorName} já está alocado(a) na ${otherMachine.name} (${otherMachine.code}). A mesma pessoa não pode estar em duas máquinas ao mesmo tempo.`,
          });
          return;
        }
      }

      for (const colSlot of nextColadores) {
        if (!colSlot.operatorId) continue;
        const emp = db.employees.find((e) => e.id === colSlot.operatorId);
        if (!emp) continue;
        const empSide = emp.workSide || 'Ambos';
        if (colSlot.label === 'Colador Esquerda' && empSide === 'Direito') {
          res.status(400).json({
            error: `${emp.name} atua apenas no Lado Direito e não pode trabalhar em Colador Esquerda.`,
          });
          return;
        }
        if (colSlot.label === 'Colador Direita' && empSide === 'Esquerdo') {
          res.status(400).json({
            error: `${emp.name} atua apenas no Lado Esquerdo e não pode trabalhar em Colador Direita.`,
          });
          return;
        }
      }

      const operatorsChanged =
        machine.coladores[0].operatorId !== nextColadores[0].operatorId ||
        machine.coladores[1].operatorId !== nextColadores[1].operatorId ||
        machine.arremates[0].operatorId !== nextArremates[0].operatorId ||
        machine.arremates[1].operatorId !== nextArremates[1].operatorId;

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();

      let nextWaitMinutes = Math.max(0, Math.round(Number(machine.maintenanceWaitMinutes || 0)));
      let nextWaitingStartedAt = machine.waitingMaintenanceStartedAt;

      if (body.maintenanceWaitMinutes !== undefined) {
        const rawWait = Number(body.maintenanceWaitMinutes);
        if (!Number.isFinite(rawWait) || rawWait < 0 || rawWait > 1440) {
          res.status(400).json({ error: 'Informe um tempo parado em manutenção válido (entre 0 e 1440 minutos).' });
          return;
        }
        nextWaitMinutes = Math.round(rawWait);
        nextWaitingStartedAt = nextStatus === 'Manutenção' && !machine.reallocatedTo ? nowIso : undefined;
      } else if (nextStatus === 'Manutenção') {
        if (!machine.reallocatedTo) {
          if (machine.status !== 'Manutenção' || !nextWaitingStartedAt) {
            nextWaitingStartedAt = nowIso;
          }
        } else {
          nextWaitingStartedAt = undefined;
        }
      } else {
        if (machine.status === 'Manutenção' && !machine.reallocatedTo && machine.waitingMaintenanceStartedAt) {
          nextWaitMinutes = computeMaintenanceGoalInfo(machine, nowMs).waitMinutes;
        }
        nextWaitingStartedAt = undefined;
      }

      const updatedMachine: MachineUnit = {
        ...machine,
        status: nextStatus,
        statusReason: nextStatusReason,
        statusUpdatedAt: statusChanged ? nowIso : machine.statusUpdatedAt,
        sector: body.sector || machine.sector,
        productId: nextProductId,
        materialName: nextMaterialName,
        unitLabel: nextUnitLabel,
        dailyGoal: nextDailyGoal,
        waitingMaintenanceStartedAt: nextWaitingStartedAt,
        maintenanceWaitMinutes: nextWaitMinutes,
        orderId: undefined,
        opNumber: undefined,
        coladores: nextColadores,
        arremates: nextArremates,
      };

      const maintGoalAfter = computeMaintenanceGoalInfo(updatedMachine, nowMs);

      if (nextStatus === 'Manutenção') {
        const activeTeamLabel = hasAnyOperator(updatedMachine)
          ? formatTeamLabel(updatedMachine.coladores, updatedMachine.arremates)
          : updatedMachine.reallocatedTo
          ? formatTeamLabel(updatedMachine.reallocatedTo.coladores, updatedMachine.reallocatedTo.arremates)
          : undefined;
        openOrUpdateMaintenanceOrder(db, updatedMachine, {
          reason: nextStatusReason || 'Manutenção em andamento',
          teamLabel: activeTeamLabel,
          reallocatedTo: updatedMachine.reallocatedTo
            ? {
                code: updatedMachine.reallocatedTo.toMachineCode,
                name: updatedMachine.reallocatedTo.toMachineName,
              }
            : undefined,
          timestamp: updatedMachine.statusUpdatedAt || nowIso,
        });
      } else if (machine.status === 'Manutenção' || machine.activeOsId || machine.activeOsNumber) {
        closeOpenMaintenanceOrder(db, updatedMachine, {
          resolutionNote:
            nextStatus === 'Em Operação' ? 'Máquina retornou à operação' : 'Máquina liberada como Parada',
          timestamp: nowIso,
        });
      }

      db.machines[mIdx] = updatedMachine;

      if (operatorsChanged) {
        const hadOperatorsBefore = hasAnyOperator(machine);
        const hasOperatorsAfter = hasAnyOperator(updatedMachine);
        if (hadOperatorsBefore) {
          const reasonText = !hasOperatorsAfter
            ? 'Equipe liberada e postos esvaziados'
            : 'Alteração manual da equipe na máquina';

          pushTeamMovement(db, {
            eventType: 'Nova Mudança / Troca',
            fromMachine: updatedMachine,
            toMachine: updatedMachine,
            reason: reasonText,
            coladores: hasOperatorsAfter ? nextColadores : machine.coladores,
            arremates: hasOperatorsAfter ? nextArremates : machine.arremates,
          });
        }
      }

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      const maintAdjustNote =
        maintGoalAfter.deduction > 0
          ? ` · Meta ajustada para ${maintGoalAfter.effectiveGoal}/dia (-${maintGoalAfter.deduction} un por ${maintGoalAfter.waitMinutes} min aguardando)`
          : '';
      pushHistory(db, {
        type: 'Máquina / Estação',
        reference: machine.code,
        description: `Configuração da ${machine.name} atualizada (${nextStatus}${
          nextStatusReason ? ` · Motivo: ${nextStatusReason}` : ''
        } · ${nextMaterialName} · Meta base ${nextDailyGoal}/dia${maintAdjustNote})`,
        responsible: actor?.name || 'Supervisão de Produção',
      });
      pushAudit(db, actor, {
        module: 'Controle de Produção',
        action: 'Edição de Máquina',
        targetType: 'Máquina',
        targetId: machine.id,
        targetLabel: `${machine.code} · ${machine.name}`,
        summary: `Configuração da ${machine.name} atualizada (${nextStatus} · ${nextMaterialName}${maintAdjustNote})`,
        changes: [
          { field: 'Situação', before: machine.status, after: nextStatus },
          { field: 'Produto / Material', before: machine.materialName || '—', after: nextMaterialName },
          { field: 'Meta base diária', before: String(machine.dailyGoal || 3300), after: String(nextDailyGoal) },
          {
            field: 'Meta efetiva hoje',
            before: String(computeMaintenanceGoalInfo(machine, nowMs).effectiveGoal),
            after: String(maintGoalAfter.effectiveGoal),
          },
          {
            field: 'Tempo parado manutenção (min)',
            before: String(computeMaintenanceGoalInfo(machine, nowMs).waitMinutes),
            after: String(maintGoalAfter.waitMinutes),
          },
          {
            field: 'Equipe',
            before: formatTeamLabel(machine.coladores, machine.arremates),
            after: formatTeamLabel(nextColadores, nextArremates),
          },
          { field: 'Motivo manutenção', before: machine.statusReason || '—', after: nextStatusReason || '—' },
        ],
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/:machineId/maintenance-reallocate',
    requirePerm('canOperateMachines', 'Sem permissão para remanejar equipe ou abrir manutenção.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const originIdx = db.machines.findIndex((m) => m.id === req.params.machineId);
      if (originIdx === -1) {
        res.status(404).json({ error: 'Máquina de origem não encontrada.' });
        return;
      }
      const origin = db.machines[originIdx];
      const { reason, targetMachineId } = (req.body || {}) as { reason?: string; targetMachineId?: string };

      const cleanReason = (typeof reason === 'string' ? reason.trim() : '') || origin.statusReason || '';
      if (!cleanReason) {
        res.status(400).json({ error: 'Informe o motivo da manutenção antes de remanejar.' });
        return;
      }
      if (!targetMachineId) {
        res.status(400).json({ error: 'Selecione uma máquina livre para receber a equipe.' });
        return;
      }
      const targetIdx = db.machines.findIndex((m) => m.id === targetMachineId);
      if (targetIdx === -1) {
        res.status(404).json({ error: 'Máquina de destino não encontrada.' });
        return;
      }
      const target = db.machines[targetIdx];
      if (target.id === origin.id) {
        res.status(400).json({ error: 'Selecione uma máquina diferente da máquina em manutenção.' });
        return;
      }
      if (target.status !== 'Parada' || target.reallocatedFrom || hasAnyOperator(target)) {
        res.status(400).json({
          error: `${target.name} precisa estar Parada e sem operadores para receber a equipe.`,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const prevTempIdx = origin.reallocatedTo
        ? db.machines.findIndex((m) => m.id === origin.reallocatedTo?.toMachineId)
        : -1;
      const prevTempMachine = prevTempIdx !== -1 ? db.machines[prevTempIdx] : null;
      const wasAlreadyReallocated = Boolean(origin.reallocatedTo);

      const activeSourceMachine = prevTempMachine || origin;
      const activeTeamColadores = prevTempMachine
        ? cloneSlots(prevTempMachine.coladores)
        : origin.reallocatedTo
        ? cloneSlots(origin.reallocatedTo.coladores)
        : cloneSlots(origin.coladores);
      const activeTeamArremates = prevTempMachine
        ? cloneSlots(prevTempMachine.arremates)
        : origin.reallocatedTo
        ? cloneSlots(origin.reallocatedTo.arremates)
        : cloneSlots(origin.arremates);

      if (!hasAnyOperator({ coladores: activeTeamColadores, arremates: activeTeamArremates })) {
        res.status(400).json({ error: 'Esta máquina está sem operadores alocados para remanejar.' });
        return;
      }

      const updatedTarget: MachineUnit = {
        ...target,
        reallocatedFrom: {
          fromMachineId: origin.id,
          fromMachineCode: origin.code,
          fromMachineName: origin.name,
          reason: cleanReason,
          movedAt: nowIso,
          previousStatus: 'Parada',
          previousProductId: target.productId,
          previousMaterialName: target.materialName,
          previousUnitLabel: target.unitLabel,
          previousDailyGoal: target.dailyGoal,
          previousColadores: clearSlots(target.coladores),
          previousArremates: clearSlots(target.arremates),
        },
        status: 'Em Operação',
        statusReason: undefined,
        statusUpdatedAt: nowIso,
        productId: activeSourceMachine.productId ?? origin.productId ?? target.productId,
        materialName: activeSourceMachine.materialName || origin.materialName || target.materialName,
        unitLabel: activeSourceMachine.unitLabel ?? origin.unitLabel ?? target.unitLabel,
        dailyGoal: activeSourceMachine.dailyGoal || origin.dailyGoal || target.dailyGoal,
        coladores: applyTeamOperators(target.coladores, activeTeamColadores),
        arremates: applyTeamOperators(target.arremates, activeTeamArremates),
      };

      const movedQty = transferActiveProduction(db, activeSourceMachine, updatedTarget);

      if (prevTempIdx !== -1 && prevTempMachine) {
        db.machines[prevTempIdx] = {
          ...prevTempMachine,
          status: 'Parada',
          producedQty: 0,
          savedQty: 0,
          lastSavedDate: undefined,
          lastSavedAt: undefined,
          coladores: clearSlots(prevTempMachine.coladores),
          arremates: clearSlots(prevTempMachine.arremates),
          reallocatedFrom: undefined,
          statusUpdatedAt: nowIso,
        };
      }

      const updatedOrigin: MachineUnit = {
        ...origin,
        status: 'Manutenção',
        statusReason: cleanReason,
        statusUpdatedAt: nowIso,
        waitingMaintenanceStartedAt: undefined,
        maintenanceWaitMinutes: computeMaintenanceGoalInfo(origin).waitMinutes,
        producedQty: 0,
        savedQty: 0,
        lastSavedDate: undefined,
        lastSavedAt: undefined,
        coladores: clearSlots(origin.coladores),
        arremates: clearSlots(origin.arremates),
        reallocatedTo: {
          toMachineId: target.id,
          toMachineCode: target.code,
          toMachineName: target.name,
          reason: cleanReason,
          movedAt: nowIso,
          coladores: cloneSlots(activeTeamColadores),
          arremates: cloneSlots(activeTeamArremates),
        },
      };

      openOrUpdateMaintenanceOrder(db, updatedOrigin, {
        reason: cleanReason,
        teamLabel: formatTeamLabel(activeTeamColadores, activeTeamArremates),
        reallocatedTo: { code: target.code, name: target.name },
        timestamp: nowIso,
      });

      db.machines[originIdx] = updatedOrigin;
      db.machines[targetIdx] = updatedTarget;

      pushTeamMovement(db, {
        eventType: wasAlreadyReallocated ? 'Nova Mudança / Troca' : 'Saída por Manutenção',
        fromMachine: prevTempMachine || origin,
        toMachine: updatedTarget,
        reason: cleanReason,
        transferredQty: movedQty,
        coladores: activeTeamColadores,
        arremates: activeTeamArremates,
        timestamp: nowIso,
      });

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushHistory(db, {
        type: 'Máquina / Estação',
        reference: origin.code,
        description: `${origin.name} em Manutenção (${cleanReason}) · Equipe remanejada para ${target.name} (${target.code})${
          movedQty > 0 ? ` levando ${movedQty} un produzidas` : ''
        }`,
        responsible: actor?.name || 'Supervisão de Produção',
      });
      pushAudit(db, actor, {
        module: 'Ordens de Serviço',
        action: 'Manutenção e Remanejamento',
        targetType: 'Máquina',
        targetId: origin.id,
        targetLabel: `${origin.code} → ${target.code}`,
        summary: `${origin.name} colocada em Manutenção (${cleanReason}) e equipe remanejada para ${target.name}`,
        changes: [
          { field: 'Origem', before: origin.status, after: `Manutenção (${origin.activeOsNumber || 'OS'})` },
          { field: 'Destino', before: target.code, after: `${target.code} (Em Operação)` },
        ],
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/:machineId/return-team',
    requirePerm('canOperateMachines', 'Sem permissão para retornar equipe ou encerrar manutenção.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const originIdx = db.machines.findIndex((m) => m.id === req.params.machineId);
      if (originIdx === -1) {
        res.status(404).json({ error: 'Máquina não encontrada.' });
        return;
      }
      const origin = db.machines[originIdx];
      const { returnTeam = true } = (req.body || {}) as { returnTeam?: boolean };
      const nowIso = new Date().toISOString();

      const allocation = origin.reallocatedTo;
      if (!allocation) {
        if (!hasAnyOperator(origin)) {
          res.status(400).json({ error: 'Escale ao menos um operador antes de iniciar operação.' });
          return;
        }
        const resumedOrigin: MachineUnit = {
          ...origin,
          status: 'Em Operação',
          statusReason: undefined,
          statusUpdatedAt: nowIso,
          waitingMaintenanceStartedAt: undefined,
          maintenanceWaitMinutes: computeMaintenanceGoalInfo(origin).waitMinutes,
        };
        closeOpenMaintenanceOrder(db, resumedOrigin, {
          resolutionNote: 'Máquina retornou à operação',
          timestamp: nowIso,
        });
        db.machines[originIdx] = resumedOrigin;
        await writeDb(db);
        res.json(sanitizeDbForClient(db));
        return;
      }

      const tempIdx = db.machines.findIndex((m) => m.id === allocation.toMachineId);
      const tempMachine = tempIdx !== -1 ? db.machines[tempIdx] : null;

      if (returnTeam) {
        const returningColadores = tempMachine
          ? cloneSlots(tempMachine.coladores)
          : cloneSlots(allocation.coladores);
        const returningArremates = tempMachine
          ? cloneSlots(tempMachine.arremates)
          : cloneSlots(allocation.arremates);

        const updatedOrigin: MachineUnit = {
          ...origin,
          status: 'Em Operação',
          statusReason: undefined,
          statusUpdatedAt: nowIso,
          reallocatedTo: undefined,
          productId: tempMachine?.productId ?? origin.productId,
          materialName: tempMachine?.materialName || origin.materialName,
          unitLabel: tempMachine?.unitLabel ?? origin.unitLabel,
          dailyGoal: tempMachine?.dailyGoal || origin.dailyGoal,
          coladores: applyTeamOperators(origin.coladores, returningColadores),
          arremates: applyTeamOperators(origin.arremates, returningArremates),
        };

        let movedBackQty = 0;
        if (tempIdx !== -1 && tempMachine) {
          movedBackQty = transferActiveProduction(db, tempMachine, updatedOrigin);
          db.machines[tempIdx] = {
            ...tempMachine,
            status: 'Parada',
            producedQty: 0,
            savedQty: 0,
            lastSavedDate: undefined,
            lastSavedAt: undefined,
            productId: tempMachine.reallocatedFrom?.previousProductId,
            materialName: tempMachine.reallocatedFrom?.previousMaterialName || tempMachine.materialName,
            unitLabel: tempMachine.reallocatedFrom?.previousUnitLabel,
            dailyGoal: tempMachine.reallocatedFrom?.previousDailyGoal || tempMachine.dailyGoal,
            coladores: clearSlots(tempMachine.coladores),
            arremates: clearSlots(tempMachine.arremates),
            reallocatedFrom: undefined,
            statusUpdatedAt: nowIso,
          };
        }

        closeOpenMaintenanceOrder(db, updatedOrigin, {
          resolutionNote: `Máquina retornou à operação com equipe da ${allocation.toMachineName}`,
          timestamp: nowIso,
        });

        db.machines[originIdx] = updatedOrigin;

        if (tempMachine) {
          pushTeamMovement(db, {
            eventType: 'Retorno à Máquina Original',
            fromMachine: tempMachine,
            toMachine: updatedOrigin,
            reason: `Manutenção concluída na ${origin.name} · retorno com produção acumulada`,
            transferredQty: movedBackQty,
            coladores: returningColadores,
            arremates: returningArremates,
            timestamp: nowIso,
          });
        }

        const actor = res.locals.authUser as AuthUserRecord | undefined;
        pushHistory(db, {
          type: 'Máquina / Estação',
          reference: origin.code,
          description: `${origin.name} voltou a operar e recebeu sua equipe de volta da ${allocation.toMachineName}${
            movedBackQty > 0 ? ` com ${movedBackQty} un acumuladas` : ''
          }`,
          responsible: actor?.name || 'Supervisão de Produção',
        });
        pushAudit(db, actor, {
          module: 'Ordens de Serviço',
          action: 'Retorno de Equipe',
          targetType: 'Máquina',
          targetId: origin.id,
          targetLabel: origin.code,
          summary: `Equipe retornou para ${origin.name} e OS de manutenção foi encerrada`,
        });
      } else {
        const releasedOrigin: MachineUnit = {
          ...origin,
          status: 'Parada',
          statusReason: undefined,
          statusUpdatedAt: nowIso,
          coladores: clearSlots(origin.coladores),
          arremates: clearSlots(origin.arremates),
          reallocatedTo: undefined,
        };
        closeOpenMaintenanceOrder(db, releasedOrigin, {
          resolutionNote: `Máquina liberada como Parada (equipe mantida na ${allocation.toMachineName})`,
          timestamp: nowIso,
        });
        db.machines[originIdx] = releasedOrigin;
        if (tempIdx !== -1 && tempMachine) {
          db.machines[tempIdx] = {
            ...tempMachine,
            reallocatedFrom: undefined,
          };
          pushTeamMovement(db, {
            eventType: 'Nova Mudança / Troca',
            fromMachine: tempMachine,
            toMachine: tempMachine,
            reason: `Equipe mantida na ${tempMachine.name} · ${origin.name} liberada como Parada`,
            transferredQty: tempMachine.producedQty,
            coladores: tempMachine.coladores,
            arremates: tempMachine.arremates,
            timestamp: nowIso,
          });
        }
        const actor = res.locals.authUser as AuthUserRecord | undefined;
        pushHistory(db, {
          type: 'Máquina / Estação',
          reference: origin.code,
          description: `${origin.name} liberada como Parada (equipe mantida na ${allocation.toMachineName})`,
          responsible: actor?.name || 'Supervisão de Produção',
        });
        pushAudit(db, actor, {
          module: 'Ordens de Serviço',
          action: 'Encerramento de Manutenção',
          targetType: 'Máquina',
          targetId: origin.id,
          targetLabel: origin.code,
          summary: `${origin.name} liberada como Parada (equipe mantida na ${allocation.toMachineName})`,
        });
      }

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/:machineId/save',
    requirePerm('canSaveAndReset', 'Sem permissão para salvar fechamento diário.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const mIdx = db.machines.findIndex((m) => m.id === req.params.machineId);
      if (mIdx === -1) {
        res.status(404).json({ error: 'Máquina não encontrada.' });
        return;
      }
      const machine = db.machines[mIdx];
      if (machine.producedQty <= 0) {
        res.status(400).json({ error: 'Esta máquina está zerada. Aponte a produção antes de salvar.' });
        return;
      }
      const { date } = (req.body || {}) as { date?: string };
      const closure = saveMachineOfficialClosure(db, machine, { date, source: 'manual' });
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      if (closure) {
        pushAudit(db, actor, {
          module: 'Controle de Produção',
          action: 'Fechamento Diário',
          targetType: 'Máquina',
          targetId: machine.id,
          targetLabel: `${machine.code} · ${machine.name}`,
          summary: `Fechamento salvo na ${machine.name}: ${closure.quantity} un (${closure.materialName} · ${closure.pct}% da meta)`,
        });
      }
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/save-all',
    requirePerm('canSaveAndReset', 'Sem permissão para salvar fechamento em lote.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const { date, machineIds } = (req.body || {}) as { date?: string; machineIds?: string[] };
      const filterSet = Array.isArray(machineIds) && machineIds.length > 0 ? new Set(machineIds) : null;
      let savedCount = 0;
      const savedCodes: string[] = [];

      for (const machine of db.machines) {
        if (filterSet && !filterSet.has(machine.id)) continue;
        if (machine.producedQty > (machine.savedQty || 0)) {
          saveMachineOfficialClosure(db, machine, { date, source: 'manual' });
          savedCount += 1;
          savedCodes.push(machine.code);
        }
      }

      if (savedCount === 0) {
        res.status(400).json({ error: 'Não há produção pendente de salvamento nas máquinas.' });
        return;
      }

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushAudit(db, actor, {
        module: 'Controle de Produção',
        action: 'Fechamento em Lote',
        targetType: 'Máquinas',
        targetLabel: savedCodes.join(', '),
        summary: `Fechamento salvo em ${savedCount} máquina(s): ${savedCodes.join(', ')}`,
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/reset-daily',
    requirePerm('canSaveAndReset', 'Sem permissão para zerar produção das máquinas.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const { machineIds, promptDate } = req.body as {
        machineIds?: string[];
        promptDate?: string;
      };
      const todayStr = promptDate?.trim() || new Date().toISOString().slice(0, 10);
      const targetIds = new Set(Array.isArray(machineIds) ? machineIds : []);

      const resetNames: string[] = [];
      const autoSavedNames: string[] = [];
      for (const machine of db.machines) {
        if (targetIds.has(machine.id)) {
          if (machine.producedQty > (machine.savedQty || 0)) {
            const autoClosed = saveMachineOfficialClosure(db, machine, { source: 'auto-reset' });
            if (autoClosed) autoSavedNames.push(machine.code);
          }
          machine.producedQty = 0;
          machine.savedQty = 0;
          machine.maintenanceWaitMinutes = 0;
          machine.waitingMaintenanceStartedAt =
            machine.status === 'Manutenção' && !machine.reallocatedTo ? new Date().toISOString() : undefined;
          machine.lastResetDate = todayStr;
          resetNames.push(machine.code);
        }
      }
      db.lastResetPromptDate = todayStr;

      if (resetNames.length > 0) {
        const actor = res.locals.authUser as AuthUserRecord | undefined;
        pushHistory(db, {
          type: 'Máquina / Estação',
          reference: 'Virada Diária',
          description: `Produção diária zerada em ${resetNames.length} máquina(s): ${resetNames.join(', ')}${
            autoSavedNames.length > 0 ? ` (fechamento salvo automaticamente em: ${autoSavedNames.join(', ')})` : ''
          }`,
          responsible: actor?.name || 'Supervisão de Produção',
        });
        pushAudit(db, actor, {
          module: 'Controle de Produção',
          action: 'Virada Diária / Zerar',
          targetType: 'Máquinas',
          targetLabel: resetNames.join(', '),
          summary: `Produção zerada em ${resetNames.length} máquina(s): ${resetNames.join(', ')}`,
        });
      }

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/:machineId/reset',
    requirePerm('canSaveAndReset', 'Sem permissão para zerar produção da máquina.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const mIdx = db.machines.findIndex((m) => m.id === req.params.machineId);
      if (mIdx === -1) {
        res.status(404).json({ error: 'Máquina não encontrada.' });
        return;
      }
      const { date } = (req.body || {}) as { date?: string };
      const machine = db.machines[mIdx];
      const prevQty = machine.producedQty;
      let autoSaved = false;

      if (machine.producedQty > (machine.savedQty || 0)) {
        const closed = saveMachineOfficialClosure(db, machine, { source: 'auto-reset' });
        autoSaved = Boolean(closed);
      }

      machine.producedQty = 0;
      machine.savedQty = 0;
      machine.maintenanceWaitMinutes = 0;
      machine.waitingMaintenanceStartedAt =
        machine.status === 'Manutenção' && !machine.reallocatedTo ? new Date().toISOString() : undefined;
      machine.lastResetDate = date?.trim() || new Date().toISOString().slice(0, 10);

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushHistory(db, {
        type: 'Máquina / Estação',
        reference: machine.code,
        description: `Produção da ${machine.name} zerada para 0 (anterior: ${prevQty} un${
          autoSaved ? ' · fechamento salvo automaticamente' : ''
        })`,
        responsible: actor?.name || 'Supervisão de Produção',
      });
      pushAudit(db, actor, {
        module: 'Controle de Produção',
        action: 'Zerar Máquina',
        targetType: 'Máquina',
        targetId: machine.id,
        targetLabel: `${machine.code} · ${machine.name}`,
        summary: `Produção da ${machine.name} zerada (anterior: ${prevQty} un)`,
        changes: [{ field: 'Produção no turno', before: `${prevQty} un`, after: '0 un' }],
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  api.post(
    '/machines/:machineId/produce',
    requirePerm('canProduce', 'Sem permissão para apontar produção na máquina.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const mIdx = db.machines.findIndex((m) => m.id === req.params.machineId);
      if (mIdx === -1) {
        res.status(404).json({ error: 'Máquina não encontrada.' });
        return;
      }
      const machine = db.machines[mIdx];
      if (machine.status !== 'Em Operação') {
        res.status(400).json({
          error: `${machine.name} está ${
            machine.status === 'Manutenção' ? 'em Manutenção' : 'Parada'
          }. Coloque em Operando para apontar produção.`,
        });
        return;
      }
      if (!hasAnyOperator(machine)) {
        res.status(400).json({
          error: `Escale ao menos um operador na ${machine.name} antes de apontar produção.`,
        });
        return;
      }

      const { quantity, lotCode, date, notes, productId, materialName, unitLabel, dailyGoal } = req.body as {
        quantity: number;
        lotCode?: string;
        date?: string;
        notes?: string;
        productId?: string;
        materialName?: string;
        unitLabel?: string;
        dailyGoal?: number;
      };
      const qty = Number(quantity);
      if (!qty || qty <= 0) {
        res.status(400).json({ error: 'Informe uma quantidade produzida maior que zero.' });
        return;
      }
      const lot = lotCode?.trim();
      if (!lot) {
        res.status(400).json({ error: 'Informe o lote da quantidade produzida.' });
        return;
      }

      const incomingProductId = productId !== undefined ? (productId ? String(productId).trim() : '') : undefined;
      const linkedProduct = incomingProductId
        ? db.products.find((p) => p.id === incomingProductId)
        : undefined;
      if (incomingProductId && !linkedProduct) {
        res.status(400).json({ error: 'Produto selecionado não foi encontrado no catálogo.' });
        return;
      }

      let nextProductId = machine.productId;
      let nextUnitLabel = machine.unitLabel;
      if (linkedProduct) {
        nextProductId = linkedProduct.id;
        nextUnitLabel = unitLabel !== undefined ? unitLabel.trim() || linkedProduct.unit : linkedProduct.unit;
      } else if (incomingProductId === '') {
        nextProductId = undefined;
        nextUnitLabel = unitLabel !== undefined ? unitLabel.trim() || undefined : undefined;
      } else if (materialName !== undefined && materialName.trim() !== (machine.materialName || '').trim()) {
        nextProductId = undefined;
        nextUnitLabel = unitLabel !== undefined ? unitLabel.trim() || undefined : undefined;
      } else if (unitLabel !== undefined) {
        nextUnitLabel = unitLabel.trim() || undefined;
      }

      const activeMaterialName = linkedProduct
        ? linkedProduct.name
        : (materialName?.trim() || machine.materialName || 'Material Padrão').trim();
      const parsedGoal = Number(dailyGoal);
      const activeDailyGoal =
        parsedGoal > 0
          ? Math.round(parsedGoal)
          : linkedProduct?.dailyGoal && linkedProduct.dailyGoal > 0
          ? linkedProduct.dailyGoal
          : machine.dailyGoal && machine.dailyGoal > 0
          ? machine.dailyGoal
          : 3300;
      const activeUnit =
        nextUnitLabel ||
        (activeMaterialName.toLowerCase().includes('avental') || activeMaterialName.toLowerCase().includes('aventais')
          ? 'aventais'
          : 'un');

      machine.producedQty = Number((machine.producedQty + qty).toFixed(2));
      machine.productId = nextProductId;
      machine.materialName = activeMaterialName;
      machine.unitLabel = nextUnitLabel;
      machine.dailyGoal = activeDailyGoal;
      machine.orderId = undefined;
      machine.opNumber = undefined;

      const assignedAll = [...machine.coladores, ...machine.arremates].filter((s) => Boolean(s.operatorId));
      const leadOperatorId = machine.coladores.find((c) => Boolean(c.operatorId))?.operatorId || assignedAll[0]?.operatorId || '';
      const coladorEntries = [machine.coladores[0], machine.coladores[1]].filter((c) => Boolean(c.operatorId));
      const coladorIds = Array.from(new Set(coladorEntries.map((c) => c.operatorId).filter(Boolean)));
      const coladorNames = Array.from(new Set(coladorEntries.map((c) => c.operatorName).filter(Boolean)));
      const operatorIds = Array.from(new Set(assignedAll.map((s) => s.operatorId)));
      const teamLabel = formatTeamLabel(machine.coladores, machine.arremates);

      const log: ProductionLog = {
        id: `log-${Date.now()}`,
        orderId: machine.id,
        opNumber: machine.code,
        productId: nextProductId || '',
        productName: activeMaterialName,
        employeeId: leadOperatorId,
        employeeName: teamLabel,
        operatorIds,
        coladorIds,
        coladorNames,
        materialName: activeMaterialName,
        dailyGoal: activeDailyGoal,
        quantity: qty,
        lotCode: lot,
        date: date || new Date().toISOString().slice(0, 10),
        machineCode: machine.code,
        stationLabel: 'Coladores + Arremates',
        notes: notes?.trim() || '',
        createdAt: new Date().toISOString(),
      };
      db.productionLogs.unshift(log);

      const prevProduced = Number(machine.producedQty - qty);
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      pushHistory(db, {
        type: 'Apontamento',
        reference: machine.code,
        description: `Apontamento de ${qty} ${activeUnit} (${activeMaterialName}) na ${machine.name} · Lote ${lot}`,
        quantityDelta: qty,
        unit: activeUnit,
        responsible: teamLabel,
      });
      pushAudit(db, actor, {
        module: 'Controle de Produção',
        action: 'Apontamento de Produção',
        targetType: 'Máquina',
        targetId: machine.id,
        targetLabel: `${machine.code} · ${machine.name}`,
        summary: `Apontado +${qty} ${activeUnit} (${activeMaterialName}) na ${machine.name} · Lote ${lot}`,
        changes: [
          {
            field: 'Produção acumulada',
            before: `${Math.max(0, Number(prevProduced.toFixed(2)))} ${activeUnit}`,
            after: `${machine.producedQty} ${activeUnit}`,
          },
          { field: 'Lote', after: lot },
        ],
      });

      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Perdas e desperdícios
  api.post(
    '/waste',
    requirePerm('canProduce', 'Sem permissão para registrar perdas.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const body = req.body as Partial<WasteRecord>;
      const tableNumber = body.tableNumber?.trim();
      const qty = Number(body.quantity);
      if (!tableNumber || !qty || qty <= 0) {
        res.status(400).json({ error: 'Número da mesa e quantidade de perda válidos são obrigatórios.' });
        return;
      }

      const formattedTable = /^\d+$/.test(tableNumber)
        ? `Mesa ${tableNumber.padStart(2, '0')}`
        : tableNumber;

      const record: WasteRecord = {
        id: `perda-${Date.now()}`,
        date: body.date || new Date().toISOString().slice(0, 10),
        tableNumber: formattedTable,
        quantity: qty,
        createdAt: new Date().toISOString(),
      };

      const actor = res.locals.authUser as AuthUserRecord | undefined;
      db.wasteRecords.unshift(record);
      pushHistory(db, {
        type: 'Perda / Desperdício',
        reference: formattedTable,
        description: `Perda registrada na ${formattedTable}: ${qty}`,
        quantityDelta: -qty,
        responsible: actor?.name || 'Produção',
      });
      pushAudit(db, actor, {
        module: 'Perdas',
        action: 'Registro de Perda',
        targetType: 'Perda',
        targetId: record.id,
        targetLabel: formattedTable,
        summary: `Perda registrada na ${formattedTable}: ${qty}`,
      });

      await writeDb(db);
      res.status(201).json(sanitizeDbForClient(db));
    })
  );

  api.delete(
    '/waste/:id',
    requirePerm('canDeleteRecords', 'Sem permissão para excluir registros de perda.'),
    asyncHandler(async (req, res) => {
      const db = await readDb();
      const record = db.wasteRecords.find((w) => w.id === req.params.id);
      if (!record) {
        res.status(404).json({ error: 'Registro de perda não encontrado.' });
        return;
      }
      const actor = res.locals.authUser as AuthUserRecord | undefined;
      db.wasteRecords = db.wasteRecords.filter((w) => w.id !== req.params.id);
      pushHistory(db, {
        type: 'Perda / Desperdício',
        reference: record.tableNumber || 'Perda',
        description: `Registro de perda removido (${record.tableNumber || 'Mesa'}: ${record.quantity})`,
        responsible: actor?.name || 'PCP Surgitextil',
      });
      pushAudit(db, actor, {
        module: 'Perdas',
        action: 'Exclusão de Perda',
        targetType: 'Perda',
        targetId: record.id,
        targetLabel: record.tableNumber || 'Perda',
        summary: `Registro de perda removido (${record.tableNumber || 'Mesa'}: ${record.quantity})`,
      });
      await writeDb(db);
      res.json(sanitizeDbForClient(db));
    })
  );

  // Monta nos dois caminhos para funcionar tanto no preview local (/api/*) quanto no redirect do Netlify (/.netlify/functions/api/*)
  app.use('/api', api);
  app.use('/.netlify/functions/api', api);

  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error('Erro na API Surgitextil:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Erro interno no servidor ao processar a operação.' });
      }
    }
  );

  return app;
}
