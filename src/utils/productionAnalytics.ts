import type { MachineUnit, ProductionLog, SugirtextilDatabase } from '../types';

export const MATERIAL_GOAL_PRESETS = [
  { id: 'padrao', materialName: 'Material Padrão', dailyGoal: 3300, unitLabel: 'un' },
  { id: 'aventais', materialName: 'Aventais', dailyGoal: 2200, unitLabel: 'aventais' },
] as const;

export interface MachineDailyGoalProgress {
  machineId: string;
  machineCode: string;
  machineName: string;
  status: MachineUnit['status'];
  materialName: string;
  unitLabel: string;
  dailyGoal: number;
  produced: number;
  pct: number;
  barPct: number;
  remaining: number;
  logsCount: number;
  achieved: boolean;
  coladoresLabel: string;
  arrematesLabel: string;
}

export interface MachineWeeklyStat {
  id: string;
  code: string;
  name: string;
  sector: string;
  materialName: string;
  dailyGoal: number;
  logsCount: number;
  lots: string[];
  produced: number;
  weeklyAvg: number;
  sharePct: number;
  coladoresNames: string[];
}

export interface ColadorWeeklyStat {
  key: string;
  name: string;
  role: string;
  sector: string;
  logsCount: number;
  produced: number;
  weeklyAvg: number;
  sharePct: number;
  machinesUsed: string[];
  assignedMachines: string[];
  lots: string[];
}

export interface ColadorDuoWeeklyStat {
  key: string;
  label: string;
  memberNames: string[];
  logsCount: number;
  produced: number;
  weeklyAvg: number;
  sharePct: number;
  machinesUsed: string[];
  assignedMachines: string[];
  lots: string[];
}

export interface WeeklyBucketRow {
  weekKey: string;
  label: string;
  startYmd: string;
  endYmd: string;
  logsCount: number;
  produced: number;
  lots: string[];
}

export function getLocalYmd(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getCurrentWeekRange(): { startYmd: string; endYmd: string } {
  const now = new Date();
  const day = now.getDay(); // 0=Dom, 1=Seg, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { startYmd: fmt(monday), endYmd: fmt(sunday) };
}

export function countDaysInclusive(startYmd: string, endYmd: string): number {
  const start = new Date(`${startYmd}T12:00:00`);
  const end = new Date(`${endYmd}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 7;
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

export function getWeeksMultiplier(startYmd: string, endYmd: string): number {
  const days = countDaysInclusive(startYmd, endYmd);
  return days <= 7 ? 1 : days / 7;
}

export function normalizeMaterialKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getMaterialUnitLabel(name: string, explicitUnitLabel?: string): string {
  if (explicitUnitLabel && explicitUnitLabel.trim()) {
    return explicitUnitLabel.trim();
  }
  const lower = name.toLowerCase();
  return lower.includes('avental') || lower.includes('aventais') ? 'aventais' : 'un';
}

function getMondayOfYmd(ymd: string): string {
  const dt = new Date(`${ymd.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return ymd;
  const day = dt.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, delta: number): string {
  const dt = new Date(`${ymd.slice(0, 10)}T12:00:00`);
  dt.setDate(dt.getDate() + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function computeMachineDailyGoals(
  logs: ProductionLog[],
  machines: MachineUnit[],
  targetYmd: string
): MachineDailyGoalProgress[] {
  return machines.map((m) => {
    const dayLogs = logs.filter(
      (l) => l.machineCode === m.code && l.date.slice(0, 10) === targetYmd
    );
    const produced = dayLogs.reduce((acc, l) => acc + l.quantity, 0);
    const materialName = (m.materialName || 'Material Padrão').trim();
    const dailyGoal = m.dailyGoal && m.dailyGoal > 0 ? m.dailyGoal : 3300;
    const pct = dailyGoal > 0 ? Math.round((produced / dailyGoal) * 100) : 0;

    return {
      machineId: m.id,
      machineCode: m.code,
      machineName: m.name,
      status: m.status,
      materialName,
      unitLabel: getMaterialUnitLabel(materialName, m.unitLabel),
      dailyGoal,
      produced,
      pct,
      barPct: Math.min(100, Math.max(0, pct)),
      remaining: Math.max(0, dailyGoal - produced),
      logsCount: dayLogs.length,
      achieved: dailyGoal > 0 && produced >= dailyGoal,
      coladoresLabel: m.coladores.map((c) => c.operatorName).filter(Boolean).join(' / '),
      arrematesLabel: m.arremates.map((a) => a.operatorName).filter(Boolean).join(' / '),
    };
  });
}

export function extractColadoresFromLog(
  log: ProductionLog,
  db: SugirtextilDatabase
): Array<{ key: string; name: string }> {
  const empById = new Map(db.employees.map((e) => [e.id, e]));
  const empByName = new Map(db.employees.map((e) => [e.name.trim().toLowerCase(), e]));
  const results = new Map<string, { key: string; name: string }>();

  const addEntry = (id: string | undefined, rawName: string | undefined) => {
    const cleanName = (rawName || '').trim();
    const emp = (id ? empById.get(id) : undefined) || (cleanName ? empByName.get(cleanName.toLowerCase()) : undefined);
    const resolvedId = emp?.id || id || '';
    const resolvedName = emp?.name || cleanName;
    if (!resolvedName && !resolvedId) return;
    const key = resolvedId || resolvedName.toLowerCase();
    if (!results.has(key)) {
      results.set(key, { key, name: resolvedName || resolvedId });
    }
  };

  if (log.coladorIds && log.coladorIds.length > 0) {
    log.coladorIds.forEach((id, idx) => addEntry(id, log.coladorNames?.[idx]));
    return Array.from(results.values());
  }

  if (log.coladorNames && log.coladorNames.length > 0) {
    log.coladorNames.forEach((name) => addEntry(undefined, name));
    return Array.from(results.values());
  }

  if (log.stationLabel === 'Coladores + Arremates' || log.employeeName.includes(' · ')) {
    const coladoresPart = log.employeeName.split(' · ')[0] || '';
    const names = coladoresPart
      .split(' / ')
      .map((s) => s.trim())
      .filter(Boolean);
    names.forEach((name, idx) => {
      const candidateId = log.operatorIds?.[idx];
      const candidateEmp = candidateId ? empById.get(candidateId) : undefined;
      if (candidateEmp && candidateEmp.name.trim().toLowerCase() === name.toLowerCase()) {
        addEntry(candidateEmp.id, candidateEmp.name);
      } else {
        addEntry(undefined, name);
      }
    });
    return Array.from(results.values());
  }

  if (log.stationLabel && log.stationLabel.toLowerCase().includes('colador')) {
    addEntry(log.employeeId, log.employeeName);
    return Array.from(results.values());
  }

  if (!log.stationLabel || !log.stationLabel.toLowerCase().includes('arremate')) {
    const emp = empById.get(log.employeeId);
    const isColadorRole = Boolean(emp?.role.toLowerCase().includes('colador'));
    const isAssignedColador = db.machines.some((m) =>
      m.coladores.some((slot) => slot.operatorId === log.employeeId)
    );
    if (isColadorRole || isAssignedColador) {
      addEntry(log.employeeId, log.employeeName);
    }
  }

  return Array.from(results.values());
}

export function buildCanonicalDuo(
  members: Array<{ key: string; name: string }>
): { key: string; label: string; memberNames: string[] } | null {
  if (members.length === 0) return null;
  const deduped = new Map<string, { key: string; name: string }>();
  for (const m of members) {
    if (!deduped.has(m.key)) {
      deduped.set(m.key, m);
    }
  }
  const sorted = Array.from(deduped.values()).sort((a, b) => a.key.localeCompare(b.key));
  return {
    key: sorted.map((s) => s.key).join('|'),
    label: sorted.map((s) => s.name).join(' & '),
    memberNames: sorted.map((s) => s.name),
  };
}

export function extractColadorDuoFromLog(
  log: ProductionLog,
  db: SugirtextilDatabase
): { key: string; label: string; memberNames: string[] } | null {
  const isMachineDuoLog =
    Boolean(log.coladorIds && log.coladorIds.length > 0) ||
    Boolean(log.coladorNames && log.coladorNames.length > 0) ||
    log.stationLabel === 'Coladores + Arremates' ||
    log.employeeName.includes(' · ');

  if (!isMachineDuoLog) return null;
  const members = extractColadoresFromLog(log, db);
  return buildCanonicalDuo(members);
}

export function computeMachineWeeklyStats(
  logs: ProductionLog[],
  machines: MachineUnit[],
  startYmd: string,
  endYmd: string
): { rows: MachineWeeklyStat[]; top3: MachineWeeklyStat[]; totalProduced: number } {
  const weeks = getWeeksMultiplier(startYmd, endYmd);
  const filteredLogs = logs.filter((l) => {
    const ymd = l.date.slice(0, 10);
    return ymd >= startYmd && ymd <= endYmd;
  });

  const rowsRaw = machines.map((m) => {
    const mLogs = filteredLogs.filter((l) => l.machineCode === m.code);
    const lots: string[] = [];
    let produced = 0;
    for (const log of mLogs) {
      produced += log.quantity;
      if (log.lotCode && !lots.includes(log.lotCode)) {
        lots.push(log.lotCode);
      }
    }
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      sector: m.sector,
      materialName: m.materialName || 'Material Padrão',
      dailyGoal: m.dailyGoal || 3300,
      logsCount: mLogs.length,
      lots,
      produced,
      weeklyAvg: produced / weeks,
      coladoresNames: Array.from(new Set(m.coladores.map((c) => c.operatorName).filter(Boolean))),
    };
  });

  const totalProduced = rowsRaw.reduce((acc, r) => acc + r.produced, 0);
  const rows: MachineWeeklyStat[] = rowsRaw
    .map((r) => ({
      ...r,
      sharePct: totalProduced > 0 ? Math.round((r.produced / totalProduced) * 100) : 0,
    }))
    .sort((a, b) => b.produced - a.produced || a.code.localeCompare(b.code));

  const top3 = rows.filter((r) => r.produced > 0).slice(0, 3);
  return { rows, top3, totalProduced };
}

export function computeColadorWeeklyStats(
  logs: ProductionLog[],
  db: SugirtextilDatabase,
  startYmd: string,
  endYmd: string,
  machineCodeFilter = 'ALL'
): { rows: ColadorWeeklyStat[]; top3: ColadorWeeklyStat[]; totalProduced: number } {
  const weeks = getWeeksMultiplier(startYmd, endYmd);
  const filteredLogs = logs.filter((l) => {
    const ymd = l.date.slice(0, 10);
    const inDate = ymd >= startYmd && ymd <= endYmd;
    const inMachine = machineCodeFilter === 'ALL' || l.machineCode === machineCodeFilter;
    return inDate && inMachine;
  });

  const empById = new Map(db.employees.map((e) => [e.id, e]));
  const assignedMap = new Map<string, string[]>();
  for (const m of db.machines) {
    if (machineCodeFilter !== 'ALL' && m.code !== machineCodeFilter) continue;
    for (const slot of m.coladores) {
      if (!slot.operatorId && !slot.operatorName) continue;
      const key = slot.operatorId || slot.operatorName.trim().toLowerCase();
      const list = assignedMap.get(key) || [];
      if (!list.includes(m.code)) list.push(m.code);
      assignedMap.set(key, list);
    }
  }

  const map = new Map<
    string,
    {
      key: string;
      name: string;
      role: string;
      sector: string;
      logsCount: number;
      produced: number;
      machinesUsed: string[];
      lots: string[];
    }
  >();

  for (const emp of db.employees) {
    const isAssigned = assignedMap.has(emp.id);
    const isColadorRole = emp.role.toLowerCase().includes('colador');
    if (isAssigned || (machineCodeFilter === 'ALL' && isColadorRole)) {
      map.set(emp.id, {
        key: emp.id,
        name: emp.name,
        role: emp.role,
        sector: emp.sector,
        logsCount: 0,
        produced: 0,
        machinesUsed: [],
        lots: [],
      });
    }
  }

  for (const log of filteredLogs) {
    const coladores = extractColadoresFromLog(log, db);
    for (const col of coladores) {
      const emp = empById.get(col.key);
      const curr = map.get(col.key) || {
        key: col.key,
        name: emp?.name || col.name,
        role: emp?.role || 'Operador Colador',
        sector: emp?.sector || 'Produção',
        logsCount: 0,
        produced: 0,
        machinesUsed: [],
        lots: [],
      };
      curr.logsCount += 1;
      curr.produced += log.quantity;
      if (log.machineCode && !curr.machinesUsed.includes(log.machineCode)) {
        curr.machinesUsed.push(log.machineCode);
      }
      if (log.lotCode && !curr.lots.includes(log.lotCode)) {
        curr.lots.push(log.lotCode);
      }
      map.set(col.key, curr);
    }
  }

  const rawRows = Array.from(map.values());
  const totalProduced = rawRows.reduce((acc, r) => acc + r.produced, 0);

  const rows: ColadorWeeklyStat[] = rawRows
    .map((r) => ({
      ...r,
      weeklyAvg: r.produced / weeks,
      sharePct: totalProduced > 0 ? Math.round((r.produced / totalProduced) * 100) : 0,
      assignedMachines: assignedMap.get(r.key) || [],
    }))
    .sort((a, b) => b.produced - a.produced || b.logsCount - a.logsCount || a.name.localeCompare(b.name));

  const top3 = rows.filter((r) => r.produced > 0).slice(0, 3);
  return { rows, top3, totalProduced };
}

export function computeColadorDuoWeeklyStats(
  logs: ProductionLog[],
  db: SugirtextilDatabase,
  startYmd: string,
  endYmd: string,
  machineCodeFilter = 'ALL'
): { rows: ColadorDuoWeeklyStat[]; top3: ColadorDuoWeeklyStat[]; totalProduced: number } {
  const weeks = getWeeksMultiplier(startYmd, endYmd);
  const filteredLogs = logs.filter((l) => {
    const ymd = l.date.slice(0, 10);
    const inDate = ymd >= startYmd && ymd <= endYmd;
    const inMachine = machineCodeFilter === 'ALL' || l.machineCode === machineCodeFilter;
    return inDate && inMachine;
  });

  const empById = new Map(db.employees.map((e) => [e.id, e]));
  const assignedMap = new Map<string, string[]>();
  const map = new Map<
    string,
    {
      key: string;
      label: string;
      memberNames: string[];
      logsCount: number;
      produced: number;
      machinesUsed: string[];
      lots: string[];
    }
  >();

  // Semear duplas atualmente escaladas nas máquinas
  for (const m of db.machines) {
    if (machineCodeFilter !== 'ALL' && m.code !== machineCodeFilter) continue;
    const members = [m.coladores[0], m.coladores[1]]
      .filter((s) => s.operatorId || s.operatorName)
      .map((s) => {
        const emp = s.operatorId ? empById.get(s.operatorId) : undefined;
        const name = emp?.name || s.operatorName;
        return { key: emp?.id || s.operatorId || name.toLowerCase(), name };
      });
    const duo = buildCanonicalDuo(members);
    if (!duo) continue;

    const assigned = assignedMap.get(duo.key) || [];
    if (!assigned.includes(m.code)) assigned.push(m.code);
    assignedMap.set(duo.key, assigned);

    if (!map.has(duo.key)) {
      map.set(duo.key, {
        key: duo.key,
        label: duo.label,
        memberNames: duo.memberNames,
        logsCount: 0,
        produced: 0,
        machinesUsed: [],
        lots: [],
      });
    }
  }

  for (const log of filteredLogs) {
    const duo = extractColadorDuoFromLog(log, db);
    if (!duo) continue;
    const curr = map.get(duo.key) || {
      key: duo.key,
      label: duo.label,
      memberNames: duo.memberNames,
      logsCount: 0,
      produced: 0,
      machinesUsed: [],
      lots: [],
    };
    curr.logsCount += 1;
    curr.produced += log.quantity;
    if (log.machineCode && !curr.machinesUsed.includes(log.machineCode)) {
      curr.machinesUsed.push(log.machineCode);
    }
    if (log.lotCode && !curr.lots.includes(log.lotCode)) {
      curr.lots.push(log.lotCode);
    }
    map.set(duo.key, curr);
  }

  const rawRows = Array.from(map.values());
  const totalProduced = rawRows.reduce((acc, r) => acc + r.produced, 0);

  const rows: ColadorDuoWeeklyStat[] = rawRows
    .map((r) => ({
      ...r,
      weeklyAvg: r.produced / weeks,
      sharePct: totalProduced > 0 ? Math.round((r.produced / totalProduced) * 100) : 0,
      assignedMachines: assignedMap.get(r.key) || [],
    }))
    .sort((a, b) => b.produced - a.produced || b.logsCount - a.logsCount || a.label.localeCompare(b.label));

  const top3 = rows.filter((r) => r.produced > 0).slice(0, 3);
  return { rows, top3, totalProduced };
}

export function computeWeeklyBuckets(logs: ProductionLog[]): WeeklyBucketRow[] {
  const weekMap = new Map<string, WeeklyBucketRow>();

  for (const log of logs) {
    const ymd = log.date.slice(0, 10);
    const mondayYmd = getMondayOfYmd(ymd);
    const sundayYmd = addDaysYmd(mondayYmd, 6);
    const [, m1, d1] = mondayYmd.split('-');
    const [, m2, d2] = sundayYmd.split('-');

    const curr = weekMap.get(mondayYmd) || {
      weekKey: mondayYmd,
      label: `${d1}/${m1} a ${d2}/${m2}`,
      startYmd: mondayYmd,
      endYmd: sundayYmd,
      logsCount: 0,
      produced: 0,
      lots: [],
    };
    curr.logsCount += 1;
    curr.produced += log.quantity;
    if (log.lotCode && !curr.lots.includes(log.lotCode)) {
      curr.lots.push(log.lotCode);
    }
    weekMap.set(mondayYmd, curr);
  }

  return Array.from(weekMap.values()).sort((a, b) => b.weekKey.localeCompare(a.weekKey));
}
