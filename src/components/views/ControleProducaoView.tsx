import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Clock,
  Droplet,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Settings2,
  Wrench,
} from 'lucide-react';
import type {
  DailyClosure,
  Employee,
  MachineOperatorSlot,
  MachineStatus,
  MachineUnit,
  MaintenanceOrder,
  Product,
  ProductionLog,
  UserActionPermissions,
} from '../../types';
import { formatDate, formatDateTime, formatNumber, parseLocaleNumber, sanitizeDecimalInput } from '../../utils/format';
import {
  calculateGoalDeductionForMinutes,
  computeMachineDailyGoals,
  computeMaintenanceGoalInfo,
  formatWaitDuration,
  getHourlyDeductionRate,
  getLocalYmd,
  getMaterialUnitLabel,
} from '../../utils/productionAnalytics';
import { Modal } from '../Modal';

interface ControleProducaoViewProps {
  machines: MachineUnit[];
  employees: Employee[];
  products: Product[];
  logs: ProductionLog[];
  dailyClosures?: DailyClosure[];
  maintenanceOrders?: MaintenanceOrder[];
  lastResetPromptDate?: string;
  permissions?: UserActionPermissions;
  onUpdateMachine: (machineId: string, payload: Partial<MachineUnit>) => Promise<void>;
  onProduceMachine: (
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
  ) => Promise<void>;
  onSaveMachine: (machineId: string, date: string) => Promise<void>;
  onSaveAllMachines: (date: string) => Promise<void>;
  onResetMachinesDaily: (machineIds: string[], promptDate: string) => Promise<void>;
  onResetSingleMachine: (machineId: string, date: string) => Promise<void>;
  onMaintenanceReallocate: (
    machineId: string,
    payload: { reason: string; targetMachineId: string }
  ) => Promise<void>;
  onReturnTeam: (machineId: string, returnTeam: boolean) => Promise<void>;
}

function MachineStatusText({ status }: { status: MachineStatus }) {
  if (status === 'Em Operação') {
    return <span className="shrink-0 text-[11px] font-medium text-emerald-700 whitespace-nowrap">Em Operação</span>;
  }
  if (status === 'Manutenção') {
    return <span className="shrink-0 text-[11px] font-medium text-amber-700 whitespace-nowrap">Manutenção</span>;
  }
  return <span className="shrink-0 text-[11px] font-medium text-red-700 whitespace-nowrap">Parada</span>;
}

function hasAnyOperator(machine: Pick<MachineUnit, 'coladores' | 'arremates'>): boolean {
  return [...machine.coladores, ...machine.arremates].some((slot) => Boolean(slot.operatorId));
}

function isEmployeeCompatibleWithColadorSlot(
  emp: Employee,
  slotLabel: MachineOperatorSlot['label']
): boolean {
  const side = emp.workSide || 'Ambos';
  if (side === 'Ambos') return true;
  if (slotLabel === 'Colador Esquerda') return side === 'Esquerdo';
  if (slotLabel === 'Colador Direita') return side === 'Direito';
  return true;
}

function getOrderedColadorCandidates(employees: Employee[], slotLabel: MachineOperatorSlot['label']): Employee[] {
  const targetSide = slotLabel === 'Colador Esquerda' ? 'Esquerdo' : 'Direito';
  const score = (emp: Employee) => {
    const side = emp.workSide || 'Ambos';
    if (side === targetSide) return 0;
    if (side === 'Ambos') return 1;
    return 2;
  };
  return [...employees].sort((a, b) => score(a) - score(b));
}

function formatEmployeeSideSuffix(emp: Employee): string {
  if (!emp.workSide) return '';
  return emp.workSide === 'Ambos' ? ' · Ambos' : ` · Lado ${emp.workSide}`;
}

export function ControleProducaoView({
  machines,
  employees,
  products,
  logs,
  dailyClosures = [],
  maintenanceOrders = [],
  lastResetPromptDate,
  permissions,
  onUpdateMachine,
  onProduceMachine,
  onSaveMachine,
  onSaveAllMachines,
  onResetMachinesDaily,
  onResetSingleMachine,
  onMaintenanceReallocate,
  onReturnTeam,
}: ControleProducaoViewProps) {
  const canProduce = permissions?.canProduce ?? true;
  const canOperateMachines = permissions?.canOperateMachines ?? true;
  const canSaveAndReset = permissions?.canSaveAndReset ?? true;

  const [machineFilter, setMachineFilter] = useState<'Todas' | MachineStatus>('Todas');
  const [machineSearch, setMachineSearch] = useState('');
  const [savingMachineId, setSavingMachineId] = useState<string | null>(null);
  const [statusSavingMachineId, setStatusSavingMachineId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Modal de motivo de manutenção + opção de remanejar equipe + ajuste de meta
  const [maintModalMachine, setMaintModalMachine] = useState<MachineUnit | null>(null);
  const [maintReason, setMaintReason] = useState('');
  const [maintActionMode, setMaintActionMode] = useState<'wait' | 'reallocate'>('wait');
  const [maintTargetMachineId, setMaintTargetMachineId] = useState('');
  const [maintWaitMinutesInput, setMaintWaitMinutesInput] = useState('');
  const [maintError, setMaintError] = useState('');
  const [maintSaving, setMaintSaving] = useState(false);

  // Modal de retorno da equipe ao voltar máquina para Operando
  const [returnModalMachine, setReturnModalMachine] = useState<MachineUnit | null>(null);
  const [returnSaving, setReturnSaving] = useState(false);

  // Modal para escalar equipe diretamente ao clicar Operando em máquina vazia
  const [startModalMachine, setStartModalMachine] = useState<MachineUnit | null>(null);
  const [startColadores, setStartColadores] = useState<[MachineOperatorSlot, MachineOperatorSlot] | null>(null);
  const [startArremates, setStartArremates] = useState<[MachineOperatorSlot, MachineOperatorSlot] | null>(null);
  const [startProductId, setStartProductId] = useState('');
  const [startMaterialName, setStartMaterialName] = useState('Material Padrão');
  const [startUnitLabel, setStartUnitLabel] = useState('un');
  const [startDailyGoal, setStartDailyGoal] = useState('3300');
  const [startError, setStartError] = useState('');
  const [startSaving, setStartSaving] = useState(false);

  // Modal único de apontamento por máquina
  const [produceMachine, setProduceMachine] = useState<MachineUnit | null>(null);
  const [prodQty, setProdQty] = useState('');
  const [prodLotCode, setProdLotCode] = useState('');
  const [prodDate, setProdDate] = useState(getLocalYmd());
  const [prodProductId, setProdProductId] = useState('');
  const [prodMaterialName, setProdMaterialName] = useState('Material Padrão');
  const [prodUnitLabel, setProdUnitLabel] = useState('un');
  const [prodDailyGoal, setProdDailyGoal] = useState('3300');
  const [prodNotes, setProdNotes] = useState('');
  const [prodError, setProdError] = useState('');
  const [prodSaving, setProdSaving] = useState(false);

  // Modal configuração da máquina (Status + Produto/Meta + Colador Esquerda/Direita + Arremate 1/2)
  const [configMachine, setConfigMachine] = useState<MachineUnit | null>(null);
  const [cfgStatus, setCfgStatus] = useState<MachineStatus>('Em Operação');
  const [cfgStatusReason, setCfgStatusReason] = useState('');
  const [cfgProductId, setCfgProductId] = useState('');
  const [cfgMaterialName, setCfgMaterialName] = useState('Material Padrão');
  const [cfgUnitLabel, setCfgUnitLabel] = useState('un');
  const [cfgDailyGoal, setCfgDailyGoal] = useState('3300');
  const [cfgMaintWaitMinutes, setCfgMaintWaitMinutes] = useState('0');
  const [cfgColadores, setCfgColadores] = useState<[MachineOperatorSlot, MachineOperatorSlot] | null>(null);
  const [cfgArremates, setCfgArremates] = useState<[MachineOperatorSlot, MachineOperatorSlot] | null>(null);
  const [cfgError, setCfgError] = useState('');
  const [cfgSaving, setCfgSaving] = useState(false);

  // Modal de zerar produção diária (pergunta quais máquinas zerar)
  const [dailyResetOpen, setDailyResetOpen] = useState(false);
  const [dailyResetAuto, setDailyResetAuto] = useState(false);
  const [selectedResetIds, setSelectedResetIds] = useState<string[]>([]);
  const [resetSaving, setResetSaving] = useState(false);

  // Modal de confirmação individual para zerar 1 máquina
  const [singleResetMachine, setSingleResetMachine] = useState<MachineUnit | null>(null);
  const [singleResetSaving, setSingleResetSaving] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const todayYmd = getLocalYmd();
  const maintenancePresets = ['Troca de peça', 'Ajuste mecânico', 'Problema elétrico', 'Limpeza técnica'];

  const hasLiveWaitingMaint = machines.some(
    (m) => m.status === 'Manutenção' && !m.reallocatedTo && Boolean(m.waitingMaintenanceStartedAt)
  );

  useEffect(() => {
    if (!hasLiveWaitingMaint) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, [hasLiveWaitingMaint]);

  useEffect(() => {
    if (!canSaveAndReset) return;
    const hasProduction = machines.some((m) => m.producedQty > 0);
    if (lastResetPromptDate !== todayYmd && hasProduction) {
      setSelectedResetIds(machines.filter((m) => m.producedQty > 0).map((m) => m.id));
      setDailyResetAuto(true);
      setDailyResetOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResetPromptDate, todayYmd, canSaveAndReset]);

  const runningMachines = machines.filter((m) => m.status === 'Em Operação').length;
  const maintMachines = machines.filter((m) => m.status === 'Manutenção').length;
  const waitingMaintCount = machines.filter(
    (m) => m.status === 'Manutenção' && !m.reallocatedTo
  ).length;
  const stoppedMachines = machines.filter((m) => m.status === 'Parada').length;
  const machineLogs = logs.filter((l) => Boolean(l.machineCode && l.machineCode.startsWith('M-')));
  const currentMonthYm = todayYmd.slice(0, 7);
  const currentMonthLabel = `${currentMonthYm.slice(5, 7)}/${currentMonthYm.slice(0, 4)}`;
  const monthlyMachinesQty = machineLogs
    .filter((l) => l.date.slice(0, 7) === currentMonthYm)
    .reduce((acc, l) => acc + Number(l.quantity || 0), 0);

  const machineDailyGoals = computeMachineDailyGoals(logs, machines, todayYmd, nowMs);
  const goalByMachineId = new Map(machineDailyGoals.map((g) => [g.machineId, g]));
  const achievedGoalsCount = machineDailyGoals.filter((g) => g.achieved).length;
  const adjustedGoalsCount = machineDailyGoals.filter((g) => g.goalDeduction > 0).length;
  const pendingSaveMachines = machines.filter((m) => m.producedQty > (m.savedQty || 0));

  const filteredMachines = machines.filter((m) => {
    const matchSt = machineFilter === 'Todas' || m.status === machineFilter;
    const q = machineSearch.trim().toLowerCase();
    const allSlots = [...m.coladores, ...m.arremates];
    const matchQ =
      !q ||
      m.code.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.sector.toLowerCase().includes(q) ||
      (m.materialName || '').toLowerCase().includes(q) ||
      allSlots.some((s) => s.operatorName.toLowerCase().includes(q));
    return matchSt && matchQ;
  });

  const resolveMachineProduct = (machine: MachineUnit): Product | undefined => {
    if (machine.productId) {
      const byId = products.find((p) => p.id === machine.productId);
      if (byId) return byId;
    }
    const matLower = (machine.materialName || '').trim().toLowerCase();
    if (!matLower) return undefined;
    return products.find((p) => p.name.trim().toLowerCase() === matLower);
  };

  const openMachineProduce = (machine: MachineUnit) => {
    if (!canProduce || machine.status !== 'Em Operação' || !hasAnyOperator(machine)) return;
    const matched = resolveMachineProduct(machine);
    const matName = matched?.name || machine.materialName || 'Material Padrão';
    setProduceMachine(machine);
    setProdQty('');
    setProdLotCode('');
    setProdDate(getLocalYmd());
    setProdProductId(matched?.id || '');
    setProdMaterialName(matName);
    setProdUnitLabel(matched?.unit || machine.unitLabel || getMaterialUnitLabel(matName));
    setProdDailyGoal(String(machine.dailyGoal || matched?.dailyGoal || 3300));
    setProdNotes('');
    setProdError('');
  };

  const getAvailableTargetMachines = (originId: string) =>
    machines
      .filter((m) => m.id !== originId && m.status === 'Parada' && !m.reallocatedFrom && !hasAnyOperator(m))
      .sort((a, b) => a.code.localeCompare(b.code));

  const openMaintenanceModal = (machine: MachineUnit, defaultMode: 'wait' | 'reallocate' = 'wait') => {
    if (!canOperateMachines) return;
    const candidates = getAvailableTargetMachines(machine.id);
    const canReallocate = hasAnyOperator(machine) || Boolean(machine.reallocatedTo);
    const effectiveMode = canReallocate ? defaultMode : 'wait';
    const currentWait = computeMaintenanceGoalInfo(machine, Date.now()).waitMinutes;
    setMaintModalMachine(machine);
    setMaintReason(machine.statusReason || '');
    setMaintActionMode(effectiveMode);
    setMaintTargetMachineId(candidates[0]?.id || '');
    setMaintWaitMinutesInput(currentWait > 0 ? String(currentWait) : '');
    setMaintError('');
  };

  const openStartTeamModal = (machine: MachineUnit) => {
    if (!canOperateMachines) return;
    const matched = resolveMachineProduct(machine);
    const matName = matched?.name || machine.materialName || 'Material Padrão';
    setStartModalMachine(machine);
    setStartColadores([{ ...machine.coladores[0] }, { ...machine.coladores[1] }]);
    setStartArremates([{ ...machine.arremates[0] }, { ...machine.arremates[1] }]);
    setStartProductId(matched?.id || '');
    setStartMaterialName(matName);
    setStartUnitLabel(matched?.unit || machine.unitLabel || getMaterialUnitLabel(matName));
    setStartDailyGoal(String(machine.dailyGoal || matched?.dailyGoal || 3300));
    setStartError('');
  };

  const getOperatorAssignedMachine = (operatorId: string, excludeMachineId: string): MachineUnit | undefined => {
    if (!operatorId) return undefined;
    return machines.find(
      (m) =>
        m.id !== excludeMachineId &&
        [...m.coladores, ...m.arremates].some((slot) => slot.operatorId === operatorId)
    );
  };

  const validateTeamUniqueness = (
    targetMachineId: string,
    coladores: [MachineOperatorSlot, MachineOperatorSlot],
    arremates: [MachineOperatorSlot, MachineOperatorSlot]
  ): string | null => {
    const allSlots = [...coladores, ...arremates];
    const seen = new Set<string>();
    for (const slot of allSlots) {
      if (!slot.operatorId) continue;
      if (seen.has(slot.operatorId)) {
        return `${slot.operatorName} não pode ocupar mais de um posto na mesma máquina.`;
      }
      seen.add(slot.operatorId);
      const otherMachine = getOperatorAssignedMachine(slot.operatorId, targetMachineId);
      if (otherMachine) {
        return `${slot.operatorName} já está alocado(a) na ${otherMachine.name} (${otherMachine.code}). A mesma pessoa não pode estar em duas máquinas ao mesmo tempo.`;
      }
    }
    for (const colSlot of coladores) {
      if (!colSlot.operatorId) continue;
      const emp = employees.find((item) => item.id === colSlot.operatorId);
      if (emp && !isEmployeeCompatibleWithColadorSlot(emp, colSlot.label)) {
        return `${emp.name} atua apenas no Lado ${emp.workSide} e não pode trabalhar em ${colSlot.label}.`;
      }
    }
    return null;
  };

  const handleStartTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startModalMachine || !startColadores || !startArremates) return;
    if (!hasAnyOperator({ coladores: startColadores, arremates: startArremates })) {
      setStartError('Selecione ao menos um operador para iniciar a máquina.');
      return;
    }
    const uniquenessErr = validateTeamUniqueness(startModalMachine.id, startColadores, startArremates);
    if (uniquenessErr) {
      setStartError(uniquenessErr);
      return;
    }
    const matName = startMaterialName.trim();
    const goalVal = parseLocaleNumber(startDailyGoal);
    if (!matName || !goalVal || goalVal <= 0) {
      setStartError('Selecione um produto e informe uma meta diária válida.');
      return;
    }
    setStartError('');
    setStartSaving(true);
    try {
      await onUpdateMachine(startModalMachine.id, {
        status: 'Em Operação',
        statusReason: undefined,
        productId: startProductId || undefined,
        materialName: matName,
        unitLabel: startUnitLabel || undefined,
        dailyGoal: Math.round(goalVal),
        coladores: startColadores,
        arremates: startArremates,
      });
      setStartModalMachine(null);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Erro ao iniciar operação da máquina.');
    } finally {
      setStartSaving(false);
    }
  };

  const handleQuickStatusChange = async (machine: MachineUnit, targetStatus: MachineStatus) => {
    if (!canOperateMachines || statusSavingMachineId === machine.id) return;
    if (targetStatus === 'Manutenção') {
      openMaintenanceModal(machine, machine.reallocatedTo ? 'reallocate' : 'wait');
      return;
    }
    if (targetStatus === 'Em Operação' && machine.reallocatedTo) {
      setReturnModalMachine(machine);
      return;
    }
    if (targetStatus === 'Em Operação' && !hasAnyOperator(machine)) {
      openStartTeamModal(machine);
      return;
    }
    if (machine.status === targetStatus) return;
    setStatusSavingMachineId(machine.id);
    try {
      await onUpdateMachine(machine.id, { status: targetStatus, statusReason: undefined });
    } catch {
      // Estado permanece consistente caso ocorra erro de rede
    } finally {
      setStatusSavingMachineId((curr) => (curr === machine.id ? null : curr));
    }
  };

  const handleMaintModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintModalMachine) return;
    const reason = maintReason.trim();
    if (!reason) {
      setMaintError('Informe o motivo da manutenção antes de confirmar.');
      return;
    }
    if (maintActionMode === 'reallocate' && !maintTargetMachineId) {
      setMaintError('Selecione uma máquina livre para receber a equipe.');
      return;
    }
    const parsedWait = maintWaitMinutesInput.trim() === '' ? undefined : Number(maintWaitMinutesInput);
    if (parsedWait !== undefined && (!Number.isFinite(parsedWait) || parsedWait < 0 || parsedWait > 1440)) {
      setMaintError('Informe um tempo de parada válido (entre 0 e 1440 minutos).');
      return;
    }
    setMaintError('');
    setMaintSaving(true);
    try {
      if (maintActionMode === 'reallocate') {
        await onMaintenanceReallocate(maintModalMachine.id, {
          reason,
          targetMachineId: maintTargetMachineId,
        });
      } else {
        await onUpdateMachine(maintModalMachine.id, {
          status: 'Manutenção',
          statusReason: reason,
          ...(parsedWait !== undefined ? { maintenanceWaitMinutes: Math.round(parsedWait) } : {}),
        });
      }
      setMaintModalMachine(null);
    } catch (err) {
      setMaintError(err instanceof Error ? err.message : 'Não foi possível registrar a manutenção.');
    } finally {
      setMaintSaving(false);
    }
  };

  const handleConfirmReturnTeam = async (shouldReturnTeam: boolean) => {
    if (!returnModalMachine || returnSaving) return;
    setReturnSaving(true);
    try {
      await onReturnTeam(returnModalMachine.id, shouldReturnTeam);
      setReturnModalMachine(null);
    } catch {
      // Mantém modal aberto se ocorrer erro
    } finally {
      setReturnSaving(false);
    }
  };

  const handleMachineProduceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!produceMachine) return;
    const qty = parseLocaleNumber(prodQty);
    if (!qty || qty <= 0) {
      setProdError('Digite uma quantidade produzida maior que zero.');
      return;
    }
    const lot = prodLotCode.trim();
    if (!lot) {
      setProdError('Informe o lote da quantidade produzida.');
      return;
    }
    const matName = prodMaterialName.trim();
    const goalVal = parseLocaleNumber(prodDailyGoal);
    if (!matName || !goalVal || goalVal <= 0) {
      setProdError('Selecione um produto e informe uma meta diária válida.');
      return;
    }
    setProdError('');
    setProdSaving(true);
    try {
      await onProduceMachine(produceMachine.id, {
        quantity: qty,
        lotCode: lot,
        date: prodDate,
        notes: prodNotes,
        productId: prodProductId || undefined,
        materialName: matName,
        unitLabel: prodUnitLabel || undefined,
        dailyGoal: Math.round(goalVal),
      });
      setProduceMachine(null);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : 'Erro ao apontar produção.');
    } finally {
      setProdSaving(false);
    }
  };

  const openMachineConfig = (machine: MachineUnit) => {
    if (!canOperateMachines) return;
    const matched = resolveMachineProduct(machine);
    const matName = matched?.name || machine.materialName || 'Material Padrão';
    const currentWait = computeMaintenanceGoalInfo(machine, Date.now()).waitMinutes;
    setConfigMachine(machine);
    setCfgStatus(machine.status);
    setCfgStatusReason(machine.statusReason || '');
    setCfgProductId(matched?.id || '');
    setCfgMaterialName(matName);
    setCfgUnitLabel(matched?.unit || machine.unitLabel || getMaterialUnitLabel(matName));
    setCfgDailyGoal(String(machine.dailyGoal || matched?.dailyGoal || 3300));
    setCfgMaintWaitMinutes(String(currentWait));
    setCfgColadores([{ ...machine.coladores[0] }, { ...machine.coladores[1] }]);
    setCfgArremates([{ ...machine.arremates[0] }, { ...machine.arremates[1] }]);
    setCfgError('');
  };

  const handleConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configMachine || !cfgColadores || !cfgArremates) return;
    const matName = cfgMaterialName.trim();
    const goalVal = parseLocaleNumber(cfgDailyGoal);
    if (!matName || !goalVal || goalVal <= 0) {
      setCfgError('Selecione um produto e informe uma meta diária maior que zero.');
      return;
    }
    const parsedMaintWait = cfgMaintWaitMinutes.trim() === '' ? 0 : Number(cfgMaintWaitMinutes);
    if (!Number.isFinite(parsedMaintWait) || parsedMaintWait < 0 || parsedMaintWait > 1440) {
      setCfgError('Informe um tempo parado em manutenção válido (0 a 1440 minutos).');
      return;
    }
    const trimmedReason = cfgStatusReason.trim();
    if (cfgStatus === 'Manutenção' && !trimmedReason) {
      setCfgError('Informe o motivo da manutenção.');
      return;
    }
    if (cfgStatus === 'Em Operação' && !hasAnyOperator({ coladores: cfgColadores, arremates: cfgArremates })) {
      setCfgError('Escale ao menos um operador antes de colocar a máquina em operação.');
      return;
    }
    const uniquenessErr = validateTeamUniqueness(configMachine.id, cfgColadores, cfgArremates);
    if (uniquenessErr) {
      setCfgError(uniquenessErr);
      return;
    }
    const initialWait = computeMaintenanceGoalInfo(configMachine, Date.now()).waitMinutes;
    const waitChanged = Math.round(parsedMaintWait) !== initialWait;
    setCfgError('');
    setCfgSaving(true);
    try {
      await onUpdateMachine(configMachine.id, {
        status: cfgStatus,
        statusReason: cfgStatus === 'Manutenção' ? trimmedReason : undefined,
        productId: cfgProductId || undefined,
        materialName: matName,
        unitLabel: cfgUnitLabel || undefined,
        dailyGoal: Math.round(goalVal),
        ...(waitChanged ? { maintenanceWaitMinutes: Math.round(parsedMaintWait) } : {}),
        coladores: cfgColadores,
        arremates: cfgArremates,
      });
      setConfigMachine(null);
    } catch (err) {
      setCfgError(err instanceof Error ? err.message : 'Erro ao atualizar a máquina.');
    } finally {
      setCfgSaving(false);
    }
  };

  const openManualDailyReset = () => {
    setSelectedResetIds(machines.filter((m) => m.producedQty > 0).map((m) => m.id));
    setDailyResetAuto(false);
    setDailyResetOpen(true);
  };

  const toggleResetMachine = (id: string) => {
    setSelectedResetIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleConfirmDailyReset = async (idsToReset: string[]) => {
    setResetSaving(true);
    try {
      await onResetMachinesDaily(idsToReset, todayYmd);
      setDailyResetOpen(false);
    } finally {
      setResetSaving(false);
    }
  };

  const handleConfirmSingleReset = async () => {
    if (!singleResetMachine) return;
    setSingleResetSaving(true);
    try {
      await onResetSingleMachine(singleResetMachine.id, todayYmd);
      setSingleResetMachine(null);
    } finally {
      setSingleResetSaving(false);
    }
  };

  const handleSaveSingleMachine = async (machine: MachineUnit) => {
    if (savingMachineId === machine.id || machine.producedQty <= 0) return;
    setSavingMachineId(machine.id);
    try {
      await onSaveMachine(machine.id, todayYmd);
    } finally {
      setSavingMachineId((curr) => (curr === machine.id ? null : curr));
    }
  };

  const handleSaveAll = async () => {
    if (savingAll || pendingSaveMachines.length === 0) return;
    setSavingAll(true);
    try {
      await onSaveAllMachines(todayYmd);
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Faixa Compacta de Resumo em Linha Única */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Máquinas Ativas</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
              {runningMachines} / {machines.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {machines.length} máquinas
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Produção nas Máquinas</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-blue-700 tabular-nums">
              {formatNumber(monthlyMachinesQty, 0)} un
            </div>
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            Acumulado · {currentMonthLabel}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Paradas / Manutenção</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-amber-700 tabular-nums">
              {maintMachines + stoppedMachines}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {maintMachines} manut.{waitingMaintCount > 0 ? ` (${waitingMaintCount} aguard.)` : ''} · {stoppedMachines} parada(s)
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Metas Batidas Hoje</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-emerald-700 tabular-nums">
              {achievedGoalsCount} / {machines.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {adjustedGoalsCount > 0
              ? `${adjustedGoalsCount} meta(s) ajustada(s)`
              : `${machineLogs.length} apont.`}
          </span>
        </div>
      </section>

      {/* Filtro das 20 Máquinas */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200/90 bg-white px-4 py-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {(['Todas', 'Em Operação', 'Manutenção', 'Parada'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setMachineFilter(st)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                machineFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={machineSearch}
              onChange={(e) => setMachineSearch(e.target.value)}
              placeholder="Buscar máquina ou operador..."
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
          {canSaveAndReset && (
            <>
              <button
                type="button"
                disabled={savingAll || pendingSaveMachines.length === 0}
                onClick={handleSaveAll}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  pendingSaveMachines.length > 0
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50'
                    : 'border border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Save className="h-3.5 w-3.5" />
                {savingAll
                  ? 'Salvando...'
                  : pendingSaveMachines.length > 0
                  ? `Salvar Tudo (${pendingSaveMachines.length})`
                  : 'Tudo Salvo'}
              </button>
              <button
                type="button"
                onClick={openManualDailyReset}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Zerar Produção
              </button>
            </>
          )}
        </div>
      </div>

      {/* Grade Compacta: 4 Máquinas por Linha */}
      {filteredMachines.length === 0 ? (
        <div className="rounded-lg border border-slate-200/90 bg-white p-10 text-center text-sm text-slate-500">
          Nenhuma máquina encontrada para os filtros aplicados.
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredMachines.map((machine) => {
            const machineMat = machine.materialName || 'Material Padrão';
            const goalProgress = goalByMachineId.get(machine.id);
            const baseDailyGoal = goalProgress?.baseDailyGoal ?? (machine.dailyGoal || 3300);
            const machineGoal = goalProgress?.dailyGoal ?? baseDailyGoal;
            const goalDeduction = goalProgress?.goalDeduction ?? 0;
            const waitMinutes = goalProgress?.maintenanceWaitMinutes ?? 0;
            const hourlyRate = goalProgress?.hourlyDeductionRate ?? getHourlyDeductionRate(baseDailyGoal);
            const producedToday = goalProgress?.produced ?? 0;
            const pct = goalProgress?.pct ?? 0;
            const barPct = goalProgress?.barPct ?? 0;
            const unitLabel = goalProgress?.unitLabel ?? 'un';
            const achieved = goalProgress?.achieved ?? false;
            const savedQty = machine.savedQty || 0;
            const hasProduced = machine.producedQty > 0;
            const hasUnsaved = machine.producedQty > savedQty;
            const isSavedCurrent = hasProduced && !hasUnsaved;
            const isSavingThis = savingMachineId === machine.id;
            const isUpdatingStatus = statusSavingMachineId === machine.id;
            const isOperational = machine.status === 'Em Operação';

            return (
              <article
                key={machine.id}
                className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
                  machine.status === 'Manutenção'
                    ? 'border-amber-300 bg-amber-50/20'
                    : machine.status === 'Parada'
                    ? 'border-red-200 bg-red-50/15'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  {/* Cabeçalho Compacto */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-slate-900">{machine.name}</h3>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">{machine.code}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <MachineStatusText status={machine.status} />
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="truncate font-medium text-slate-700">{machineMat}</span>
                      </div>
                    </div>
                    {canOperateMachines && (
                      <button
                        type="button"
                        onClick={() => openMachineConfig(machine)}
                        title={`Configurar ${machine.name}`}
                        aria-label={`Configurar ${machine.name}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Controles Rápidos: Operando / Manutenção / Parada */}
                  <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1">
                    <button
                      type="button"
                      disabled={!canOperateMachines || isUpdatingStatus}
                      onClick={() => handleQuickStatusChange(machine, 'Em Operação')}
                      aria-pressed={machine.status === 'Em Operação'}
                      className={`inline-flex items-center justify-center gap-1 rounded px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        machine.status === 'Em Operação'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 disabled:opacity-60 disabled:cursor-not-allowed'
                      }`}
                    >
                      <Play className="h-2.5 w-2.5 shrink-0" />
                      Operando
                    </button>
                    <button
                      type="button"
                      disabled={!canOperateMachines || isUpdatingStatus}
                      onClick={() => handleQuickStatusChange(machine, 'Manutenção')}
                      aria-pressed={machine.status === 'Manutenção'}
                      className={`inline-flex items-center justify-center gap-1 rounded px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        machine.status === 'Manutenção'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 disabled:opacity-60 disabled:cursor-not-allowed'
                      }`}
                    >
                      <Wrench className="h-2.5 w-2.5 shrink-0" />
                      Manutenção
                    </button>
                    <button
                      type="button"
                      disabled={!canOperateMachines || isUpdatingStatus}
                      onClick={() => handleQuickStatusChange(machine, 'Parada')}
                      aria-pressed={machine.status === 'Parada'}
                      className={`inline-flex items-center justify-center gap-1 rounded px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        machine.status === 'Parada'
                          ? 'bg-red-700 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 disabled:opacity-60 disabled:cursor-not-allowed'
                      }`}
                    >
                      <Pause className="h-2.5 w-2.5 shrink-0" />
                      Parada
                    </button>
                  </div>

                  {machine.status === 'Manutenção' && (() => {
                    const tempTarget = machine.reallocatedTo
                      ? machines.find((m) => m.id === machine.reallocatedTo?.toMachineId)
                      : undefined;
                    const activeOs = maintenanceOrders.find(
                      (o) => o.machineId === machine.id && o.status === 'Aberta'
                    );
                    const activeOsNumber = activeOs?.osNumber || machine.activeOsNumber;
                    return (
                      <div className="mt-2 space-y-1 text-[11px]">
                        {activeOsNumber && (
                          <div className="font-mono font-semibold text-amber-800 tabular-nums">
                            {activeOsNumber} · OS Aberta
                          </div>
                        )}
                        <div className="truncate text-amber-800" title={machine.statusReason || 'Em manutenção'}>
                          <span className="font-semibold">Motivo:</span>{' '}
                          {machine.statusReason || 'Manutenção em andamento'}
                        </div>
                        {machine.reallocatedTo ? (
                          <div className="space-y-0.5 text-blue-700">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                Equipe na{' '}
                                <strong className="font-semibold">
                                  {machine.reallocatedTo.toMachineName} ({machine.reallocatedTo.toMachineCode})
                                </strong>
                              </span>
                              {canOperateMachines && (
                                <button
                                  type="button"
                                  onClick={() => openMaintenanceModal(machine, 'reallocate')}
                                  className="shrink-0 font-medium text-blue-700 underline hover:text-blue-900 whitespace-nowrap"
                                >
                                  Trocar
                                </button>
                              )}
                            </div>
                            {tempTarget && tempTarget.producedQty > 0 && (
                              <div className="font-mono text-[11px] font-medium text-blue-800 tabular-nums">
                                Saldo na reserva: {formatNumber(tempTarget.producedQty, 0)}{' '}
                                {getMaterialUnitLabel(tempTarget.materialName || 'Material Padrão', tempTarget.unitLabel)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-amber-800">
                              <span className="inline-flex items-center gap-1 font-medium">
                                <Clock className="h-3 w-3 shrink-0" />
                                Aguardando manutenção
                                {waitMinutes > 0 && ` · ${formatWaitDuration(waitMinutes)}`}
                              </span>
                              {canOperateMachines && (
                                <button
                                  type="button"
                                  onClick={() => openMaintenanceModal(machine, 'wait')}
                                  className="shrink-0 font-medium text-blue-700 underline hover:text-blue-900 whitespace-nowrap"
                                >
                                  Ajustar tempo
                                </button>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-amber-700 tabular-nums">
                              {goalDeduction > 0
                                ? `Meta reduzida em -${formatNumber(goalDeduction, 0)} ${unitLabel} (${formatNumber(baseDailyGoal, 0)} → ${formatNumber(machineGoal, 0)})`
                                : `Sem máquina livre · redução automática de ${formatNumber(hourlyRate, 0)} ${unitLabel}/h`}
                            </div>
                            {hasAnyOperator(machine) && canOperateMachines && (
                              <button
                                type="button"
                                onClick={() => openMaintenanceModal(machine, 'reallocate')}
                                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
                              >
                                <ArrowRightLeft className="h-3 w-3 shrink-0" />
                                Remanejar equipe para máquina livre
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {machine.status === 'Parada' && (
                    <div className="mt-2 text-[11px] text-red-700">
                      {hasAnyOperator(machine)
                        ? 'Máquina parada · apontamento bloqueado'
                        : 'Máquina parada · sem operador'}
                    </div>
                  )}
                  {machine.reallocatedFrom && (
                    <div className="mt-2 truncate text-[11px] font-medium text-blue-700">
                      Equipe temporária da {machine.reallocatedFrom.fromMachineName} (
                      {machine.reallocatedFrom.fromMachineCode})
                    </div>
                  )}

                  {/* Equipe em Texto Limpo — Clicar para Editar */}
                  <button
                    type="button"
                    disabled={!canOperateMachines}
                    onClick={() => openMachineConfig(machine)}
                    title={canOperateMachines ? 'Clique para editar material, meta, operadores ou status' : 'Visualização da equipe'}
                    className={`group mt-3 w-full border-y border-slate-100 py-2.5 text-left transition-colors ${
                      canOperateMachines
                        ? 'hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-blue-600'
                        : 'cursor-default'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700">
                          <Droplet className="h-3 w-3 shrink-0" />
                          Colagem
                        </span>
                        {canOperateMachines && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                            <Pencil className="h-2.5 w-2.5" />
                            Editar
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="shrink-0 text-[11px] text-slate-400">Esq.</span>
                        <span
                          className={`truncate text-xs ${
                            machine.coladores[0].operatorName
                              ? 'font-medium text-slate-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {machine.coladores[0].operatorName || 'Sem operador'}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="shrink-0 text-[11px] text-slate-400">Dir.</span>
                        <span
                          className={`truncate text-xs ${
                            machine.coladores[1].operatorName
                              ? 'font-medium text-slate-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {machine.coladores[1].operatorName || 'Sem operador'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                      <div className="flex items-center">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <Scissors className="h-3 w-3 shrink-0" />
                          Arremate
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="shrink-0 text-[11px] text-slate-400">Arr. 1</span>
                        <span
                          className={`truncate text-xs ${
                            machine.arremates[0].operatorName
                              ? 'font-medium text-slate-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {machine.arremates[0].operatorName || 'Sem operador'}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="shrink-0 text-[11px] text-slate-400">Arr. 2</span>
                        <span
                          className={`truncate text-xs ${
                            machine.arremates[1].operatorName
                              ? 'font-medium text-slate-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {machine.arremates[1].operatorName || 'Sem operador'}
                        </span>
                      </div>
                    </div>
                  </button>
                </div>

                {/* Progresso da Meta Diária Independente da Máquina / Grupo */}
                <div className="mt-2.5 space-y-1 border-b border-slate-100 pb-2.5">
                  <div className="flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
                    <span className="truncate text-slate-500">
                      Meta hoje ({unitLabel})
                    </span>
                    <span className={`shrink-0 font-mono font-semibold ${achieved ? 'text-emerald-700' : 'text-slate-700'}`}>
                      {formatNumber(producedToday, 0)} / {formatNumber(machineGoal, 0)} · {pct}%
                    </span>
                  </div>
                  {goalDeduction > 0 && (
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-amber-700 tabular-nums">
                      <span>Base {formatNumber(baseDailyGoal, 0)}</span>
                      <span>
                        -{formatNumber(goalDeduction, 0)} ({formatWaitDuration(waitMinutes)} manut.)
                      </span>
                    </div>
                  )}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        achieved ? 'bg-emerald-600' : 'bg-blue-700'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>

                {/* Rodapé Compacto: Produzido + Status de Salvamento + Botões (Zerar / Salvar / Apontar) */}
                <div className="mt-2.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-slate-400">Produzido</div>
                      <div className="font-mono text-sm font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatNumber(machine.producedQty, 0)} {unitLabel}
                      </div>
                      {hasProduced && (
                        <div
                          className={`mt-0.5 text-[11px] font-medium tabular-nums ${
                            isSavedCurrent ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isSavedCurrent
                            ? `Salvo (${formatNumber(savedQty, 0)} ${unitLabel})`
                            : savedQty > 0
                            ? `Salvo ${formatNumber(savedQty, 0)} · +${formatNumber(machine.producedQty - savedQty, 0)} pendente`
                            : 'Aguardando salvar'}
                        </div>
                      )}
                    </div>
                    {hasProduced && canSaveAndReset && (
                      <button
                        type="button"
                        onClick={() => setSingleResetMachine(machine)}
                        title={`Zerar ${machine.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Zerar
                      </button>
                    )}
                  </div>

                  <div className={`grid gap-2 ${canSaveAndReset ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {canSaveAndReset && (
                      <button
                        type="button"
                        disabled={!hasUnsaved || isSavingThis}
                        onClick={() => handleSaveSingleMachine(machine)}
                        title={
                          isSavedCurrent
                            ? 'Produção atual já salva no fechamento oficial'
                            : hasUnsaved
                            ? 'Salvar fechamento oficial desta máquina'
                            : 'Aponte a produção antes de salvar'
                        }
                        className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          hasUnsaved
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50'
                            : isSavedCurrent
                            ? 'border border-emerald-200 bg-emerald-50/70 text-emerald-700 cursor-default'
                            : 'border border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {isSavedCurrent ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                        {isSavingThis ? 'Salvando...' : isSavedCurrent ? 'Salvo' : 'Salvar'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!canProduce || !isOperational || !hasAnyOperator(machine)}
                      onClick={() => openMachineProduce(machine)}
                      title={
                        !canProduce
                          ? 'Seu login não tem permissão para apontar produção'
                          : isOperational && hasAnyOperator(machine)
                          ? `Apontar produção na ${machine.name}`
                          : machine.status === 'Manutenção'
                          ? 'Apontamento bloqueado: máquina em manutenção'
                          : !hasAnyOperator(machine)
                          ? 'Apontamento bloqueado: sem operador escalado'
                          : 'Apontamento bloqueado: máquina parada'
                      }
                      className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        canProduce && isOperational && hasAnyOperator(machine)
                          ? 'bg-blue-700 text-white hover:bg-blue-800'
                          : 'border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {canProduce && isOperational && hasAnyOperator(machine) ? (
                        <Plus className="h-3.5 w-3.5" />
                      ) : (
                        <Lock className="h-3.5 w-3.5" />
                      )}
                      {!canProduce
                        ? 'Sem Permissão'
                        : isOperational && hasAnyOperator(machine)
                        ? 'Apontar'
                        : 'Bloqueado'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Últimos Apontamentos */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-base font-semibold text-slate-900">Apontamentos Recentes de Produção</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Lançamentos por máquina, equipe (Colador Esq/Dir + Arremate 1 e 2) e lote
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Data / Registro</th>
                <th className="px-4 py-3">Máquina</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Equipe / Responsável</th>
                <th className="px-4 py-3">Lote</th>
                <th className="px-6 py-3 text-right">Qtd. Produzida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {machineLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                    Nenhum apontamento registrado nas máquinas até o momento.
                  </td>
                </tr>
              ) : (
                machineLogs.slice(0, 10).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                      {log.machineCode || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {log.materialName || log.productName || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{log.employeeName}</td>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                      {log.lotCode || '—'}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      +{formatNumber(log.quantity, 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fechamentos Oficiais Salvos */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Fechamentos Oficiais Salvos</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Registros consolidados pelo botão Salvar ou gravados automaticamente ao zerar
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {dailyClosures.length} fechamento(s)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Data / Horário</th>
                <th className="px-4 py-3">Máquina</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Equipe</th>
                <th className="px-4 py-3 text-right">Salvo / Meta</th>
                <th className="px-6 py-3">Tipo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dailyClosures.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                    Nenhum fechamento oficial salvo até o momento.
                  </td>
                </tr>
              ) : (
                dailyClosures.slice(0, 20).map((closure) => {
                  const linkedMachine = machines.find((m) => m.id === closure.machineId);
                  const unitLabel = getMaterialUnitLabel(
                    closure.materialName || 'Material Padrão',
                    linkedMachine?.unitLabel
                  );
                  return (
                    <tr key={closure.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">{formatDate(closure.date)}</div>
                        <div className="text-[11px] text-slate-400">{formatDateTime(closure.savedAt)}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-medium text-slate-900">{closure.machineName}</span>
                        <span className="ml-2 font-mono text-xs text-slate-400">{closure.machineCode}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{closure.materialName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{closure.teamLabel || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={`font-semibold ${closure.achieved ? 'text-emerald-700' : 'text-blue-700'}`}>
                          {formatNumber(closure.quantity, 0)}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          / {formatNumber(closure.dailyGoal, 0)} {unitLabel}
                        </span>
                        <span className={`ml-2 font-semibold ${closure.achieved ? 'text-emerald-700' : 'text-slate-700'}`}>
                          {closure.pct}%
                        </span>
                        {closure.goalDeduction && closure.goalDeduction > 0 ? (
                          <div className="mt-0.5 text-[10px] font-normal text-amber-700">
                            base {formatNumber(closure.baseDailyGoal || closure.dailyGoal + closure.goalDeduction, 0)} · -
                            {formatNumber(closure.goalDeduction, 0)} manut.
                          </div>
                        ) : null}
                      </td>
                      <td className="px-6 py-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            closure.source === 'auto-reset'
                              ? 'font-medium text-amber-700'
                              : 'font-medium text-emerald-700'
                          }
                        >
                          {closure.source === 'auto-reset' ? 'Salvo ao zerar' : 'Fechamento manual'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Único de Apontar Produção na Máquina */}
      <Modal
        open={Boolean(produceMachine)}
        onClose={() => setProduceMachine(null)}
        title={produceMachine ? `Apontar Produção · ${produceMachine.name} (${produceMachine.code})` : 'Apontar Produção'}
        subtitle={
          produceMachine
            ? `Produzido acumulado na máquina: ${formatNumber(produceMachine.producedQty, 0)} ${getMaterialUnitLabel(
                produceMachine.materialName || 'Material Padrão',
                produceMachine.unitLabel
              )}`
            : undefined
        }
      >
        {produceMachine && (
          <form onSubmit={handleMachineProduceSubmit} className="space-y-4">
            {prodError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{prodError}</div>
            )}

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div>
                  <span className="text-slate-500">{produceMachine.coladores[0].label}:</span>{' '}
                  <span className="font-medium text-slate-800">
                    {produceMachine.coladores[0].operatorName || 'Sem operador'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">{produceMachine.coladores[1].label}:</span>{' '}
                  <span className="font-medium text-slate-800">
                    {produceMachine.coladores[1].operatorName || 'Sem operador'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">{produceMachine.arremates[0].label}:</span>{' '}
                  <span className="font-medium text-slate-800">
                    {produceMachine.arremates[0].operatorName || 'Sem operador'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">{produceMachine.arremates[1].label}:</span>{' '}
                  <span className="font-medium text-slate-800">
                    {produceMachine.arremates[1].operatorName || 'Sem operador'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/60 p-3">
              <div className="text-xs font-medium text-slate-700">Produto Produzido e Meta Diária</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">Produto Selecionado</label>
                  {products.length > 0 ? (
                    <select
                      value={prodProductId}
                      onChange={(e) => {
                        const selected = products.find((p) => p.id === e.target.value);
                        if (selected) {
                          setProdProductId(selected.id);
                          setProdMaterialName(selected.name);
                          setProdUnitLabel(selected.unit || 'un');
                          setProdDailyGoal(String(selected.dailyGoal && selected.dailyGoal > 0 ? selected.dailyGoal : 3300));
                        } else {
                          setProdProductId('');
                        }
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {!prodProductId && (
                        <option value="">Atual (sem vínculo): {prodMaterialName}</option>
                      )}
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.unit} · Meta {formatNumber(p.dailyGoal || 3300, 0)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      type="text"
                      value={prodMaterialName}
                      onChange={(e) => setProdMaterialName(e.target.value)}
                      placeholder="Ex: Aventais ou Material Padrão"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Meta Diária ({prodUnitLabel || 'un'})
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={prodDailyGoal}
                    onChange={(e) => setProdDailyGoal(sanitizeDecimalInput(e.target.value))}
                    placeholder="Ex: 3300 ou 2200"
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Quantidade Produzida</label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  required
                  value={prodQty}
                  onChange={(e) => setProdQty(sanitizeDecimalInput(e.target.value))}
                  placeholder="Digite a quantidade (ex: 150)"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Lote *</label>
                <input
                  required
                  type="text"
                  value={prodLotCode}
                  onChange={(e) => setProdLotCode(e.target.value)}
                  placeholder="Ex: LT-104 ou 2026-01"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Data</label>
                <input
                  required
                  type="date"
                  value={prodDate}
                  onChange={(e) => setProdDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Observação</label>
                <input
                  value={prodNotes}
                  onChange={(e) => setProdNotes(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  placeholder="Detalhes da produção ou observações"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setProduceMachine(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={prodSaving}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {prodSaving ? 'Registrando...' : 'Confirmar Apontamento'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Configurar Máquina (Status, Material/Meta, Colador Esquerda/Direita + Arremate 1/2) */}
      <Modal
        open={Boolean(configMachine)}
        onClose={() => setConfigMachine(null)}
        title={configMachine ? `Configurar ${configMachine.name} (${configMachine.code})` : 'Configurar Máquina'}
        subtitle="Defina status, material com meta diária e equipe da máquina"
        maxWidth="max-w-2xl"
      >
        {configMachine && cfgColadores && cfgArremates && (
          <form onSubmit={handleConfigSubmit} className="space-y-5">
            {cfgError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{cfgError}</div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Status da Máquina</label>
                <select
                  value={cfgStatus}
                  onChange={(e) => setCfgStatus(e.target.value as MachineStatus)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="Em Operação">Em Operação</option>
                  <option value="Manutenção">Manutenção</option>
                  <option value="Parada">Parada</option>
                </select>
              </div>
              {cfgStatus === 'Manutenção' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Motivo da Manutenção *</label>
                  <input
                    required
                    type="text"
                    value={cfgStatusReason}
                    onChange={(e) => setCfgStatusReason(e.target.value)}
                    placeholder="Ex: Troca de peça ou ajuste mecânico"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">Produto Produzido e Meta Diária</span>
                {cfgProductId && (
                  <span className="font-mono text-[11px] text-slate-500">Unidade: {cfgUnitLabel || 'un'}</span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Produto Selecionado</label>
                  {products.length > 0 ? (
                    <select
                      value={cfgProductId}
                      onChange={(e) => {
                        const selected = products.find((p) => p.id === e.target.value);
                        if (selected) {
                          setCfgProductId(selected.id);
                          setCfgMaterialName(selected.name);
                          setCfgUnitLabel(selected.unit || 'un');
                          setCfgDailyGoal(String(selected.dailyGoal && selected.dailyGoal > 0 ? selected.dailyGoal : 3300));
                        } else {
                          setCfgProductId('');
                        }
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {!cfgProductId && (
                        <option value="">Atual (sem vínculo): {cfgMaterialName}</option>
                      )}
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.unit} · Meta {formatNumber(p.dailyGoal || 3300, 0)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      type="text"
                      value={cfgMaterialName}
                      onChange={(e) => setCfgMaterialName(e.target.value)}
                      placeholder="Ex: Aventais ou Material Padrão"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Meta Diária Base ({cfgUnitLabel || 'un'})
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={cfgDailyGoal}
                    onChange={(e) => setCfgDailyGoal(sanitizeDecimalInput(e.target.value))}
                    placeholder="Ex: 3300 ou 2200"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {(() => {
                const parsedBase = parseLocaleNumber(cfgDailyGoal) || 3300;
                const parsedWait = Math.max(0, Math.round(Number(cfgMaintWaitMinutes || 0) || 0));
                const previewDed = calculateGoalDeductionForMinutes(parsedBase, parsedWait);
                const previewEffective = Math.max(0, Math.round(parsedBase) - previewDed);
                const previewRate = getHourlyDeductionRate(parsedBase);
                return (
                  <div className="border-t border-slate-200 pt-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-700">
                        Tempo aguardando manutenção hoje (minutos)
                      </label>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        Taxa: -{formatNumber(previewRate, 0)} {cfgUnitLabel || 'un'}/h
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cfgMaintWaitMinutes}
                        onChange={(e) => setCfgMaintWaitMinutes(sanitizeDecimalInput(e.target.value))}
                        placeholder="0"
                        className="w-28 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      {[
                        { label: '0 min', val: '0' },
                        { label: '30 min', val: '30' },
                        { label: '1 hora', val: '60' },
                        { label: '2 horas', val: '120' },
                      ].map((preset) => (
                        <button
                          key={preset.val}
                          type="button"
                          onClick={() => setCfgMaintWaitMinutes(preset.val)}
                          className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            String(parsedWait) === preset.val
                              ? 'border-amber-600 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {parsedWait > 0 && (
                      <div className="font-mono text-[11px] text-amber-800 tabular-nums">
                        Meta ajustada hoje: {formatNumber(parsedBase, 0)} - {formatNumber(previewDed, 0)} ={' '}
                        <strong className="font-semibold">{formatNumber(previewEffective, 0)} {cfgUnitLabel || 'un'}</strong>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Colagem em cima */}
            <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Droplet className="h-3.5 w-3.5" />
                <span>Colagem</span>
              </div>
              {cfgColadores.map((slot, idx) => {
                const otherSlotIds = new Set(
                  [...cfgColadores, ...cfgArremates]
                    .filter((s) => s.id !== slot.id && Boolean(s.operatorId))
                    .map((s) => s.operatorId)
                );
                return (
                  <div key={slot.id}>
                    <label className="mb-1 block text-xs font-medium text-slate-600">{slot.label}</label>
                    <select
                      value={slot.operatorId}
                      onChange={(e) => {
                        const emp = employees.find((item) => item.id === e.target.value);
                        const next = [...cfgColadores] as [MachineOperatorSlot, MachineOperatorSlot];
                        next[idx] = {
                          ...next[idx],
                          operatorId: e.target.value,
                          operatorName: emp?.name || '',
                        };
                        setCfgColadores(next);
                        setCfgError('');
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                    >
                      <option value="">Sem operador</option>
                      {getOrderedColadorCandidates(employees, slot.label).map((emp) => {
                        const otherMachine = getOperatorAssignedMachine(emp.id, configMachine.id);
                        const usedInSameMachine = otherSlotIds.has(emp.id);
                        const wrongSide = !isEmployeeCompatibleWithColadorSlot(emp, slot.label);
                        const disabled = Boolean(otherMachine) || usedInSameMachine || wrongSide;
                        return (
                          <option key={emp.id} value={emp.id} disabled={disabled}>
                            {emp.name}
                            {formatEmployeeSideSuffix(emp)}
                            {otherMachine
                              ? ` (alocado na ${otherMachine.code})`
                              : usedInSameMachine
                              ? ' (já nesta máquina)'
                              : wrongSide
                              ? ` (atua apenas no Lado ${emp.workSide})`
                              : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })}
            </div>

            {/* Arremate embaixo */}
            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <Scissors className="h-3.5 w-3.5" />
                <span>Arremate</span>
              </div>
              {cfgArremates.map((slot, idx) => {
                const otherSlotIds = new Set(
                  [...cfgColadores, ...cfgArremates]
                    .filter((s) => s.id !== slot.id && Boolean(s.operatorId))
                    .map((s) => s.operatorId)
                );
                return (
                  <div key={slot.id}>
                    <label className="mb-1 block text-xs font-medium text-slate-600">{slot.label}</label>
                    <select
                      value={slot.operatorId}
                      onChange={(e) => {
                        const emp = employees.find((item) => item.id === e.target.value);
                        const next = [...cfgArremates] as [MachineOperatorSlot, MachineOperatorSlot];
                        next[idx] = {
                          ...next[idx],
                          operatorId: e.target.value,
                          operatorName: emp?.name || '',
                        };
                        setCfgArremates(next);
                        setCfgError('');
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                    >
                      <option value="">Sem operador</option>
                      {employees.map((emp) => {
                        const otherMachine = getOperatorAssignedMachine(emp.id, configMachine.id);
                        const usedInSameMachine = otherSlotIds.has(emp.id);
                        const disabled = Boolean(otherMachine) || usedInSameMachine;
                        return (
                          <option key={emp.id} value={emp.id} disabled={disabled}>
                            {emp.name}
                            {otherMachine
                              ? ` (alocado na ${otherMachine.code})`
                              : usedInSameMachine
                              ? ' (já nesta máquina)'
                              : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setConfigMachine(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cfgSaving}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {cfgSaving ? 'Salvando...' : 'Salvar Configuração'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Diário: Perguntar quais máquinas zerar */}
      <Modal
        open={dailyResetOpen}
        onClose={() => {
          if (dailyResetAuto) {
            handleConfirmDailyReset([]);
          } else {
            setDailyResetOpen(false);
          }
        }}
        title={dailyResetAuto ? 'Novo Dia — Zerar Produção das Máquinas?' : 'Zerar Produção das Máquinas'}
        subtitle="Selecione cada máquina que deseja zerar para começar com 0 (os relatórios e histórico são mantidos)"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="text-slate-600 tabular-nums">
              {selectedResetIds.length} de {machines.length} máquina(s) selecionada(s) para zerar
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedResetIds(machines.filter((m) => m.producedQty > 0).map((m) => m.id))}
                className="font-medium text-blue-700 hover:text-blue-800"
              >
                Marcar com produção
              </button>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <button
                type="button"
                onClick={() => setSelectedResetIds([])}
                className="font-medium text-slate-600 hover:text-slate-900"
              >
                Desmarcar todas
              </button>
            </div>
          </div>

          <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800">
            Proteção automática: qualquer máquina selecionada com produção ainda não salva terá seu fechamento oficial gravado automaticamente no histórico e nos relatórios antes de zerar.
          </div>

          <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {machines.map((m) => {
              const checked = selectedResetIds.includes(m.id);
              const unsaved = m.producedQty > (m.savedQty || 0);
              return (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs transition-colors ${
                    checked ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5 font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleResetMachine(m.id)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span className="truncate">{m.name}</span>
                  </span>
                  <span className="shrink-0 text-right font-mono font-semibold text-slate-700 tabular-nums">
                    {formatNumber(m.producedQty, 0)} un
                    {unsaved && <span className="ml-1.5 text-[10px] font-medium text-amber-700">· salva ao zerar</span>}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={resetSaving}
              onClick={() => {
                if (dailyResetAuto) {
                  handleConfirmDailyReset([]);
                } else {
                  setDailyResetOpen(false);
                }
              }}
              className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {dailyResetAuto ? 'Não zerar (Manter valores)' : 'Cancelar'}
            </button>
            <button
              type="button"
              disabled={resetSaving || selectedResetIds.length === 0}
              onClick={() => handleConfirmDailyReset(selectedResetIds)}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {resetSaving ? 'Salvando e zerando...' : `Salvar e Zerar (${selectedResetIds.length})`}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Individual: Confirmar zerar 1 máquina */}
      <Modal
        open={Boolean(singleResetMachine)}
        onClose={() => setSingleResetMachine(null)}
        title={singleResetMachine ? `Zerar ${singleResetMachine.name}?` : 'Zerar Máquina'}
        subtitle="Confirme se deseja voltar o contador desta máquina para 0"
        maxWidth="max-w-md"
      >
        {singleResetMachine && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Deseja zerar a produção da <span className="font-semibold text-slate-900">{singleResetMachine.name}</span>{' '}
              (atualmente{' '}
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {formatNumber(singleResetMachine.producedQty, 0)} un
              </span>
              ) para ficar em <span className="font-mono font-semibold">0</span>?
            </p>
            <p className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
              {singleResetMachine.producedQty > (singleResetMachine.savedQty || 0)
                ? 'Esta máquina possui produção ainda não salva: o sistema salvará o fechamento oficial automaticamente no histórico e relatórios antes de zerar.'
                : 'A produção atual desta máquina já está salva nos fechamentos oficiais, relatórios e histórico.'}
            </p>
            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={singleResetSaving}
                onClick={() => setSingleResetMachine(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Não, manter
              </button>
              <button
                type="button"
                disabled={singleResetSaving}
                onClick={handleConfirmSingleReset}
                className="rounded-md bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {singleResetSaving ? 'Salvando e zerando...' : 'Sim, salvar e zerar'}
              </button>
            </div>
          </div>
        )}
      </Modal>
      {/* Modal Motivo da Manutenção + Remanejamento Opcional */}
      <Modal
        open={Boolean(maintModalMachine)}
        onClose={() => {
          if (!maintSaving) setMaintModalMachine(null);
        }}
        title={
          maintModalMachine
            ? `Manutenção · ${maintModalMachine.name} (${maintModalMachine.code})`
            : 'Colocar em Manutenção'
        }
        subtitle={
          maintModalMachine?.activeOsNumber
            ? `Atualize o motivo ou destino da equipe (${maintModalMachine.activeOsNumber} aberta)`
            : 'Ao confirmar, uma OS de manutenção será gerada automaticamente para esta máquina'
        }
        maxWidth="max-w-lg"
      >
        {maintModalMachine && (() => {
          const availableTargets = getAvailableTargetMachines(maintModalMachine.id);
          return (
            <form onSubmit={handleMaintModalSubmit} className="space-y-4">
              {maintError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{maintError}</div>
              )}

              <div>
                <div className="mb-2 text-xs font-medium text-slate-600">Atalhos rápidos do motivo</div>
                <div className="flex flex-wrap gap-1.5">
                  {maintenancePresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMaintReason(preset)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        maintReason.trim() === preset
                          ? 'border-amber-600 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="maint-reason-input" className="mb-1 block text-xs font-medium text-slate-700">
                  Motivo da Manutenção *
                </label>
                <textarea
                  id="maint-reason-input"
                  rows={2}
                  autoFocus
                  required
                  value={maintReason}
                  onChange={(e) => setMaintReason(e.target.value)}
                  placeholder="Descreva o problema ou serviço a realizar na máquina..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                />
              </div>

              {/* Ação da Equipe + Ajuste de Meta por Tempo Parado */}
              {(() => {
                const canReallocate = hasAnyOperator(maintModalMachine) || Boolean(maintModalMachine.reallocatedTo);
                const tempOrigin = maintModalMachine.reallocatedTo
                  ? machines.find((m) => m.id === maintModalMachine.reallocatedTo?.toMachineId)
                  : undefined;
                const qtyToMove = tempOrigin ? tempOrigin.producedQty : maintModalMachine.producedQty;
                const teamSlotsToMove = tempOrigin
                  ? [...tempOrigin.coladores, ...tempOrigin.arremates]
                  : maintModalMachine.reallocatedTo
                  ? [...maintModalMachine.reallocatedTo.coladores, ...maintModalMachine.reallocatedTo.arremates]
                  : [...maintModalMachine.coladores, ...maintModalMachine.arremates];
                const movedOperatorNames = teamSlotsToMove.map((s) => s.operatorName).filter(Boolean);

                const baseGoal = maintModalMachine.dailyGoal && maintModalMachine.dailyGoal > 0
                  ? Math.round(maintModalMachine.dailyGoal)
                  : 3300;
                const unitLabel = getMaterialUnitLabel(
                  maintModalMachine.materialName || 'Material Padrão',
                  maintModalMachine.unitLabel
                );
                const hourlyRate = getHourlyDeductionRate(baseGoal);
                const halfHourDed = calculateGoalDeductionForMinutes(baseGoal, 30);
                const twoHourDed = calculateGoalDeductionForMinutes(baseGoal, 120);
                const typedMinutes =
                  maintWaitMinutesInput.trim() === '' ? null : Math.max(0, Math.round(Number(maintWaitMinutesInput) || 0));
                const previewDed = typedMinutes !== null ? calculateGoalDeductionForMinutes(baseGoal, typedMinutes) : 0;
                const previewEffective = Math.max(0, baseGoal - previewDed);

                return (
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    {canReallocate ? (
                      <>
                        <div className="text-xs font-semibold text-slate-800">
                          Destino da Equipe (Coladores e Arremates)
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setMaintActionMode('wait')}
                            className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                              maintActionMode === 'wait'
                                ? 'border-amber-600 bg-amber-50 font-semibold text-amber-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div>Aguardar na máquina</div>
                            <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                              {availableTargets.length === 0
                                ? 'Sem máquina sobressalente livre'
                                : 'Reduz a meta pelo tempo parado'}
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={availableTargets.length === 0}
                            onClick={() => {
                              setMaintActionMode('reallocate');
                              if (!maintTargetMachineId && availableTargets[0]) {
                                setMaintTargetMachineId(availableTargets[0].id);
                              }
                            }}
                            className={`rounded-md border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50 ${
                              maintActionMode === 'reallocate'
                                ? 'border-blue-600 bg-blue-50 font-semibold text-blue-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div>Remanejar para máquina livre</div>
                            <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                              {availableTargets.length} parada(s) sem operador
                            </div>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-600">
                        Máquina sem operadores alocados no momento. Ao confirmar, ficará registrada em Manutenção.
                      </div>
                    )}

                    {maintActionMode === 'wait' && (
                      <div className="space-y-2.5 border-t border-slate-200 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-amber-900">
                            Cálculo Automático de Meta (Aguardando Manutenção)
                          </span>
                          <span className="font-mono text-[11px] font-medium text-amber-800 tabular-nums">
                            -{formatNumber(hourlyRate, 0)} {unitLabel}/hora
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-600 tabular-nums">
                          Enquanto não houver máquina livre, o sistema reduz a meta de{' '}
                          <strong className="font-semibold text-slate-800">{formatNumber(baseGoal, 0)} {unitLabel}</strong>{' '}
                          proporcionalmente ao tempo parado: 30 min (-{formatNumber(halfHourDed, 0)}) · 2h (-{formatNumber(twoHourDed, 0)}).
                        </p>

                        <div className="space-y-2">
                          <label htmlFor="maint-wait-minutes" className="block text-[11px] font-medium text-slate-700">
                            Tempo de parada (deixe em branco para contar automaticamente pelo cronômetro)
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              id="maint-wait-minutes"
                              type="text"
                              inputMode="numeric"
                              value={maintWaitMinutesInput}
                              onChange={(e) => setMaintWaitMinutesInput(sanitizeDecimalInput(e.target.value))}
                              placeholder="Automático"
                              className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
                            />
                            {[
                              { label: 'Automático', val: '' },
                              { label: `30 min (-${halfHourDed})`, val: '30' },
                              { label: `1h (-${hourlyRate})`, val: '60' },
                              { label: `2h (-${twoHourDed})`, val: '120' },
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setMaintWaitMinutesInput(opt.val)}
                                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                  maintWaitMinutesInput.trim() === opt.val
                                    ? 'border-amber-600 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {typedMinutes !== null && typedMinutes > 0 && (
                          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 font-mono text-[11px] text-amber-900 tabular-nums">
                            {formatWaitDuration(typedMinutes)} aguardando → redução de{' '}
                            <strong>-{formatNumber(previewDed, 0)} {unitLabel}</strong> · nova meta:{' '}
                            <strong>{formatNumber(previewEffective, 0)} {unitLabel}</strong>
                          </div>
                        )}
                      </div>
                    )}

                    {canReallocate && maintActionMode === 'reallocate' && (
                      <div className="space-y-2 pt-1">
                        <label htmlFor="maint-target-machine" className="block text-xs font-medium text-slate-700">
                          Escolher máquina parada e livre *
                        </label>
                        <select
                          id="maint-target-machine"
                          value={maintTargetMachineId}
                          onChange={(e) => setMaintTargetMachineId(e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          {availableTargets.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.code}) — Parada / Sem operador
                            </option>
                          ))}
                        </select>
                        <div className="text-[11px] text-slate-600">
                          Serão movidos: <span className="font-medium">{movedOperatorNames.join(', ')}</span>.
                        </div>
                        {qtyToMove > 0 && (
                          <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-blue-900 tabular-nums">
                            O saldo atual de{' '}
                            <strong className="font-mono font-semibold">{formatNumber(qtyToMove, 0)} un</strong>{' '}
                            acompanhará a equipe para a nova máquina, zerando e esvaziando a{' '}
                            {tempOrigin ? tempOrigin.name : maintModalMachine.name}.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={maintSaving}
                  onClick={() => setMaintModalMachine(null)}
                  className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={maintSaving}
                  className={`rounded-md px-4 py-2 text-xs font-medium text-white disabled:opacity-50 ${
                    maintActionMode === 'reallocate'
                      ? 'bg-blue-700 hover:bg-blue-800'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {maintSaving
                    ? 'Salvando...'
                    : maintActionMode === 'reallocate'
                    ? 'Confirmar Manutenção e Remanejar'
                    : 'Confirmar Manutenção'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Modal Retorno da Equipe ao Concluir Manutenção */}
      <Modal
        open={Boolean(returnModalMachine)}
        onClose={() => {
          if (!returnSaving) setReturnModalMachine(null);
        }}
        title={
          returnModalMachine
            ? `Retorno para Operação · ${returnModalMachine.name} (${returnModalMachine.code})`
            : 'Retornar Equipe'
        }
        subtitle="A equipe desta máquina está alocada temporariamente em outra estação"
        maxWidth="max-w-lg"
      >
        {returnModalMachine && returnModalMachine.reallocatedTo && (() => {
          const tempMachine = machines.find((m) => m.id === returnModalMachine.reallocatedTo?.toMachineId);
          const colNames = (tempMachine ? tempMachine.coladores : returnModalMachine.reallocatedTo.coladores)
            .map((s) => s.operatorName)
            .filter(Boolean)
            .join(' / ');
          const arrNames = (tempMachine ? tempMachine.arremates : returnModalMachine.reallocatedTo.arremates)
            .map((s) => s.operatorName)
            .filter(Boolean)
            .join(' / ');
          const accumulatedQty = tempMachine?.producedQty || 0;

          return (
            <div className="space-y-4">
              <div className="rounded-md border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-slate-700">
                <p>
                  A equipe da <strong className="font-semibold text-slate-900">{returnModalMachine.name}</strong> foi
                  remanejada para a{' '}
                  <strong className="font-semibold text-blue-800">
                    {returnModalMachine.reallocatedTo.toMachineName} ({returnModalMachine.reallocatedTo.toMachineCode})
                  </strong>{' '}
                  por causa de: <span className="font-medium">{returnModalMachine.reallocatedTo.reason}</span>.
                </p>
                <p className="mt-2 text-slate-600">
                  Colagem: {colNames || 'Sem colador'} · Arremate: {arrNames || 'Sem arremate'}
                </p>
                {accumulatedQty > 0 && (
                  <p className="mt-2 font-medium text-blue-900 tabular-nums">
                    Produção acumulada na {returnModalMachine.reallocatedTo.toMachineCode}:{' '}
                    <span className="font-mono font-semibold">{formatNumber(accumulatedQty, 0)} un</span> — será
                    transferida de volta para a {returnModalMachine.name}.
                  </p>
                )}
              </div>

              <p className="text-xs text-slate-600">
                Deseja retornar os colaboradores e toda a produção acumulada para a{' '}
                <strong className="text-slate-900">{returnModalMachine.name}</strong>, deixando a{' '}
                <strong className="text-slate-900">{returnModalMachine.reallocatedTo.toMachineName}</strong> Parada e
                sem operadores?
              </p>

              <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={returnSaving}
                  onClick={() => setReturnModalMachine(null)}
                  className="rounded-md border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={returnSaving}
                  onClick={() => handleConfirmReturnTeam(false)}
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Liberar {returnModalMachine.code} Parada (manter na {returnModalMachine.reallocatedTo.toMachineCode})
                </button>
                <button
                  type="button"
                  disabled={returnSaving}
                  onClick={() => handleConfirmReturnTeam(true)}
                  className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {returnSaving ? 'Retornando...' : 'Voltar Operando com Equipe e Saldo'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Alocar Equipe Direto ao Clicar Operando */}
      <Modal
        open={Boolean(startModalMachine)}
        onClose={() => {
          if (!startSaving) setStartModalMachine(null);
        }}
        title={
          startModalMachine
            ? `Alocar Equipe e Iniciar · ${startModalMachine.name} (${startModalMachine.code})`
            : 'Alocar Equipe'
        }
        subtitle="Escolha os operadores que vão trabalhar nesta máquina para liberar a operação"
        maxWidth="max-w-2xl"
      >
        {startModalMachine && startColadores && startArremates && (
          <form onSubmit={handleStartTeamSubmit} className="space-y-4">
            {startError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {startError}
              </div>
            )}

            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">Produto Produzido e Meta Diária</span>
                {startProductId && (
                  <span className="font-mono text-[11px] text-slate-500">Unidade: {startUnitLabel || 'un'}</span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Produto Selecionado</label>
                  {products.length > 0 ? (
                    <select
                      value={startProductId}
                      onChange={(e) => {
                        const selected = products.find((p) => p.id === e.target.value);
                        if (selected) {
                          setStartProductId(selected.id);
                          setStartMaterialName(selected.name);
                          setStartUnitLabel(selected.unit || 'un');
                          setStartDailyGoal(String(selected.dailyGoal && selected.dailyGoal > 0 ? selected.dailyGoal : 3300));
                        } else {
                          setStartProductId('');
                        }
                      }}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      {!startProductId && (
                        <option value="">Atual (sem vínculo): {startMaterialName}</option>
                      )}
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.unit} · Meta {formatNumber(p.dailyGoal || 3300, 0)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      type="text"
                      value={startMaterialName}
                      onChange={(e) => setStartMaterialName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Meta Diária ({startUnitLabel || 'un'})
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    value={startDailyGoal}
                    onChange={(e) => setStartDailyGoal(sanitizeDecimalInput(e.target.value))}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Droplet className="h-3.5 w-3.5" />
                <span>Colagem</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {startColadores.map((slot, idx) => {
                  const otherSlotIds = new Set(
                    [...startColadores, ...startArremates]
                      .filter((s) => s.id !== slot.id && Boolean(s.operatorId))
                      .map((s) => s.operatorId)
                  );
                  return (
                    <div key={slot.id}>
                      <label className="mb-1 block text-xs font-medium text-slate-600">{slot.label}</label>
                      <select
                        value={slot.operatorId}
                        onChange={(e) => {
                          const emp = employees.find((item) => item.id === e.target.value);
                          const next = [...startColadores] as [MachineOperatorSlot, MachineOperatorSlot];
                          next[idx] = {
                            ...next[idx],
                            operatorId: e.target.value,
                            operatorName: emp?.name || '',
                          };
                          setStartColadores(next);
                          setStartError('');
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="">Sem operador</option>
                        {getOrderedColadorCandidates(employees, slot.label).map((emp) => {
                          const otherMachine = getOperatorAssignedMachine(emp.id, startModalMachine.id);
                          const usedInSameMachine = otherSlotIds.has(emp.id);
                          const wrongSide = !isEmployeeCompatibleWithColadorSlot(emp, slot.label);
                          const disabled = Boolean(otherMachine) || usedInSameMachine || wrongSide;
                          return (
                            <option key={emp.id} value={emp.id} disabled={disabled}>
                              {emp.name}
                              {formatEmployeeSideSuffix(emp)}
                              {otherMachine
                                ? ` (alocado na ${otherMachine.code})`
                                : usedInSameMachine
                                ? ' (já nesta máquina)'
                                : wrongSide
                                ? ` (atua apenas no Lado ${emp.workSide})`
                                : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <Scissors className="h-3.5 w-3.5" />
                <span>Arremate</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {startArremates.map((slot, idx) => {
                  const otherSlotIds = new Set(
                    [...startColadores, ...startArremates]
                      .filter((s) => s.id !== slot.id && Boolean(s.operatorId))
                      .map((s) => s.operatorId)
                  );
                  return (
                    <div key={slot.id}>
                      <label className="mb-1 block text-xs font-medium text-slate-600">{slot.label}</label>
                      <select
                        value={slot.operatorId}
                        onChange={(e) => {
                          const emp = employees.find((item) => item.id === e.target.value);
                          const next = [...startArremates] as [MachineOperatorSlot, MachineOperatorSlot];
                          next[idx] = {
                            ...next[idx],
                            operatorId: e.target.value,
                            operatorName: emp?.name || '',
                          };
                          setStartArremates(next);
                          setStartError('');
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="">Sem operador</option>
                        {employees.map((emp) => {
                          const otherMachine = getOperatorAssignedMachine(emp.id, startModalMachine.id);
                          const usedInSameMachine = otherSlotIds.has(emp.id);
                          const disabled = Boolean(otherMachine) || usedInSameMachine;
                          return (
                            <option key={emp.id} value={emp.id} disabled={disabled}>
                              {emp.name}
                              {otherMachine
                                ? ` (alocado na ${otherMachine.code})`
                                : usedInSameMachine
                                ? ' (já nesta máquina)'
                                : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={startSaving}
                onClick={() => setStartModalMachine(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={startSaving}
                className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {startSaving ? 'Iniciando...' : 'Alocar Equipe e Operar'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
