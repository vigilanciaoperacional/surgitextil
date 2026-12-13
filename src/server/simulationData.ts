import type {
  DailyClosure,
  Employee,
  EmployeeWorkSide,
  HistoryEntry,
  MachineOperatorSlot,
  MachineUnit,
  MaintenanceOrder,
  ProductionLog,
  SimulationBackupSnapshot,
  SugirtextilDatabase,
  TeamMovementRecord,
} from '../types.ts';

export const SIMULATION_START_YMD = '2026-11-01';
export const SIMULATION_END_YMD = '2026-12-13';
export const SIMULATION_RANGE_LABEL = '01/11/2026 a 13/12/2026';

const COL_LEFT_NAMES: Array<{ id?: string; badge?: string; name: string; side?: EmployeeWorkSide }> = [
  { id: 'emp-1', badge: 'SUG-014', name: 'Carlos Eduardo Lima', side: 'Esquerdo' },
  { id: 'emp-2', badge: 'SUG-022', name: 'Fernanda Souza Ribeiro', side: 'Esquerdo' },
  { name: 'Lucas Gabriel Santos', side: 'Esquerdo' },
  { name: 'Rafael Henrique Oliveira', side: 'Ambos' },
  { name: 'Camila Vitória Rocha', side: 'Esquerdo' },
  { name: 'Bruno César Almeida', side: 'Esquerdo' },
  { name: 'Patrícia Gomes Ferreira', side: 'Ambos' },
  { name: 'Rodrigo Augusto Martins', side: 'Esquerdo' },
  { name: 'Aline Cristina Barbosa', side: 'Esquerdo' },
  { name: 'Tiago Pereira Nunes', side: 'Ambos' },
  { name: 'Vanessa Cristina Dias', side: 'Esquerdo' },
  { name: 'Eduardo Henrique Teixeira', side: 'Esquerdo' },
  { name: 'Mariana Lopes Cardoso', side: 'Ambos' },
  { name: 'Gustavo Ribeiro Monteiro', side: 'Esquerdo' },
  { name: 'Renata Aparecida Mendes', side: 'Esquerdo' },
  { name: 'André Luiz Nascimento', side: 'Ambos' },
  { name: 'Tatiane Moreira Freitas', side: 'Esquerdo' },
  { name: 'Felipe Augusto Batista', side: 'Esquerdo' },
  { name: 'Letícia Soares Cavalcanti', side: 'Ambos' },
  { name: 'Daniel Victor Rezende', side: 'Esquerdo' },
];

const COL_RIGHT_NAMES: Array<{ id?: string; badge?: string; name: string; side?: EmployeeWorkSide }> = [
  { id: 'emp-3', badge: 'SUG-031', name: 'Marcos Vinícius Prado', side: 'Direito' },
  { id: 'emp-5', badge: 'SUG-058', name: 'Roberto Ferreira Costa', side: 'Direito' },
  { name: 'Diego Santana Vieira', side: 'Direito' },
  { name: 'Larissa Fernandes Moraes', side: 'Ambos' },
  { name: 'Leandro Silva Araújo', side: 'Direito' },
  { name: 'Priscila Duarte Nogueira', side: 'Direito' },
  { name: 'Mateus Costa Carvalho', side: 'Ambos' },
  { name: 'Bianca Rodrigues Machado', side: 'Direito' },
  { name: 'Vinícius Rocha Correia', side: 'Direito' },
  { name: 'Amanda Souza Guimarães', side: 'Ambos' },
  { name: 'Fábio Júnior Moreira', side: 'Direito' },
  { name: 'Débora Regina Santana', side: 'Direito' },
  { name: 'Henrique Vieira Pires', side: 'Ambos' },
  { name: 'Natália Oliveira Moura', side: 'Direito' },
  { name: 'Cauã Mendes Farias', side: 'Direito' },
  { name: 'Sabrina Alves Castro', side: 'Ambos' },
  { name: 'Igor Teixeira Campos', side: 'Direito' },
  { name: 'Elaine Cristina Borges', side: 'Direito' },
  { name: 'Wesley Lima Cunha', side: 'Ambos' },
  { name: 'Raquel Ferreira Duarte', side: 'Direito' },
];

const ARREMATE_ONE_NAMES: Array<{ id?: string; badge?: string; name: string }> = [
  { id: 'emp-4', badge: 'SUG-045', name: 'Juliana Alves Mendes' },
  { name: 'Carla Beatriz Azevedo' },
  { name: 'João Pedro Siqueira' },
  { name: 'Simone Maria Tavares' },
  { name: 'Cláudio Roberto Fonseca' },
  { name: 'Viviane Aparecida Borges' },
  { name: 'Murilo César Vasconcelos' },
  { name: 'Talita Ribeiro Coelho' },
  { name: 'Everton Luiz Andrade' },
  { name: 'Gisele Cristina Pacheco' },
  { name: 'Sérgio Henrique Peixoto' },
  { name: 'Monique Santos Franco' },
  { name: 'Alexandre Vieira Ramos' },
  { name: 'Jaqueline Lima Neves' },
  { name: 'Danilo Augusto Bezerra' },
  { name: 'Adriana Paula Soares' },
  { name: 'Márcio Antônio Braga' },
  { name: 'Kátia Regina Barros' },
  { name: 'Flávio Henrique Lemos' },
  { name: 'Silvia Helena Antunes' },
];

const ARREMATE_TWO_NAMES: Array<{ name: string }> = [
  { name: 'Luana Cristina Paiva' },
  { name: 'Renan Gabriel Pinheiro' },
  { name: 'Michele Souza Aguiar' },
  { name: 'César Augusto Miranda' },
  { name: 'Tânia Regina Valente' },
  { name: 'Marcelo Henrique Brito' },
  { name: 'Erika Cristina Queiroz' },
  { name: 'Jonas Pereira Bastos' },
  { name: 'Cristiane Alves Amaral' },
  { name: 'Paulo Sérgio Torres' },
  { name: 'Sandra Regina Medeiros' },
  { name: 'Luciano Batista Chaves' },
  { name: 'Helena Maria Macedo' },
  { name: 'Alan Victor Nóbrega' },
  { name: 'Rosana Paula Gouveia' },
  { name: 'Jorge Luiz Magalhães' },
  { name: 'Valéria Cristina Dantas' },
  { name: 'Edson Ferreira Sampaio' },
  { name: 'Cíntia Moraes Salles' },
  { name: 'Welington José Leal' },
];

function buildSimulationWorkingDates(): string[] {
  const dates: string[] = [];
  const start = new Date(`${SIMULATION_START_YMD}T12:00:00Z`);
  const end = new Date(`${SIMULATION_END_YMD}T12:00:00Z`);
  const cursor = new Date(start);
  while (cursor <= end) {
    const ymd = cursor.toISOString().slice(0, 10);
    const day = cursor.getUTCDay(); // 0=Sun, 6=Sat
    // Segunda a sábado + abertura em 01/11 e fechamento em 13/12
    if (day !== 0 || ymd === SIMULATION_START_YMD || ymd === SIMULATION_END_YMD) {
      dates.push(ymd);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function makeSlot(
  machineId: string,
  suffix: string,
  label: MachineOperatorSlot['label'],
  emp: Employee
): MachineOperatorSlot {
  return {
    id: `${machineId}-${suffix}`,
    label,
    operatorId: emp.id,
    operatorName: emp.name,
  };
}

export function createSimulationBackupSnapshot(db: SugirtextilDatabase): SimulationBackupSnapshot {
  return {
    products: structuredClone(db.products || []),
    rawMaterials: structuredClone(db.rawMaterials || []),
    employees: structuredClone(db.employees || []),
    orders: structuredClone(db.orders || []),
    machines: structuredClone(db.machines || []),
    productionLogs: structuredClone(db.productionLogs || []),
    dailyClosures: structuredClone(db.dailyClosures || []),
    teamMovements: structuredClone(db.teamMovements || []),
    maintenanceOrders: structuredClone(db.maintenanceOrders || []),
    wasteRecords: structuredClone(db.wasteRecords || []),
    history: structuredClone(db.history || []),
    employeeWarnings: structuredClone(db.employeeWarnings || []),
    lastResetPromptDate: db.lastResetPromptDate,
  };
}

export function restoreSimulationBackupSnapshot(
  db: SugirtextilDatabase,
  snapshot: SimulationBackupSnapshot
): void {
  db.products = structuredClone(snapshot.products || []);
  db.rawMaterials = structuredClone(snapshot.rawMaterials || []);
  db.employees = structuredClone(snapshot.employees || []);
  db.orders = structuredClone(snapshot.orders || []);
  db.machines = structuredClone(snapshot.machines || []);
  db.productionLogs = structuredClone(snapshot.productionLogs || []);
  db.dailyClosures = structuredClone(snapshot.dailyClosures || []);
  db.teamMovements = structuredClone(snapshot.teamMovements || []);
  db.maintenanceOrders = structuredClone(snapshot.maintenanceOrders || []);
  db.wasteRecords = structuredClone(snapshot.wasteRecords || []);
  db.history = structuredClone(snapshot.history || []);
  db.employeeWarnings = structuredClone(snapshot.employeeWarnings || []);
  db.lastResetPromptDate = snapshot.lastResetPromptDate;
}

export function applyMonthlySimulationToDb(db: SugirtextilDatabase): void {
  const usedBadges = new Set<string>(
    [...COL_LEFT_NAMES, ...COL_RIGHT_NAMES, ...ARREMATE_ONE_NAMES]
      .map((x) => x.badge)
      .filter((b): b is string => Boolean(b))
  );
  let nextSeq = 100;
  const nextBadge = (): string => {
    while (usedBadges.has(`SUG-${String(nextSeq).padStart(3, '0')}`)) {
      nextSeq += 1;
    }
    const code = `SUG-${String(nextSeq).padStart(3, '0')}`;
    usedBadges.add(code);
    nextSeq += 1;
    return code;
  };

  // 80 colaboradores: 20 coladores esq, 20 coladores dir, 20 arremate 1, 20 arremate 2
  const colLeft: Employee[] = COL_LEFT_NAMES.map((item, idx) => ({
    id: item.id || `emp-sim-cl-${idx + 1}`,
    badge: item.badge || nextBadge(),
    name: item.name,
    role: 'Operador Colador',
    sector: idx < 10 ? 'Linha A · Confecção' : 'Linha B · Acabamento',
    status: 'Ativo',
    workSide: item.side || 'Esquerdo',
  }));

  const colRight: Employee[] = COL_RIGHT_NAMES.map((item, idx) => ({
    id: item.id || `emp-sim-cr-${idx + 1}`,
    badge: item.badge || nextBadge(),
    name: item.name,
    role: 'Operador Colador',
    sector: idx < 10 ? 'Linha A · Confecção' : 'Linha B · Acabamento',
    status: 'Ativo',
    workSide: item.side || 'Direito',
  }));

  const arrOne: Employee[] = ARREMATE_ONE_NAMES.map((item, idx) => ({
    id: item.id || `emp-sim-a1-${idx + 1}`,
    badge: item.badge || nextBadge(),
    name: item.name,
    role: 'Operadora de Arremate',
    sector: idx < 10 ? 'Linha A · Confecção' : 'Linha B · Acabamento',
    status: 'Ativo',
    workSide: 'Ambos',
  }));

  const arrTwo: Employee[] = ARREMATE_TWO_NAMES.map((item, idx) => ({
    id: `emp-sim-a2-${idx + 1}`,
    badge: nextBadge(),
    name: item.name,
    role: 'Operador de Arremate',
    sector: idx < 10 ? 'Linha A · Confecção' : 'Linha B · Acabamento',
    status: 'Ativo',
    workSide: 'Ambos',
  }));

  const employees: Employee[] = [...colLeft, ...colRight, ...arrOne, ...arrTwo];

  // Fatores de eficiência individuais por máquina (M-01 mais alta, M-19/M-20 menores para criar amplitude clara no ranking)
  const machineEfficiency = [
    1.04, 1.02, 0.99, 0.97, 0.95, 0.96, 0.93, 0.91, 0.87, 0.92,
    1.03, 1.01, 0.98, 0.94, 0.95, 0.92, 0.89, 0.86, 0.82, 0.78,
  ];

  const getTeamForMachinePhase = (
    mIdx: number,
    phase: 1 | 2 | 3
  ): { cLeft: Employee; cRight: Employee; a1: Employee; a2: Employee } => {
    const isLineA = mIdx < 10;
    const lineBase = isLineA ? 0 : 10;
    const linePos = mIdx - lineBase;

    const cLeft = colLeft[mIdx];
    let rightIdx = mIdx;
    let a1Idx = mIdx;
    let a2Idx = mIdx;

    if (phase === 2) {
      // Troca explícita em Linha A sem duplicar ninguém: Carlos+Roberto, Fernanda+Marcos, demais rodam em {2..9}
      if (isLineA) {
        const rightPerm = [1, 0, 3, 4, 5, 6, 7, 8, 9, 2];
        const a1Perm = [2, 1, 0, 3, 4, 5, 6, 7, 8, 9];
        rightIdx = rightPerm[linePos];
        a1Idx = a1Perm[linePos];
      } else {
        rightIdx = lineBase + ((linePos + 1) % 10);
      }
      a2Idx = lineBase + ((linePos + 2) % 10);
    } else if (phase === 3) {
      if (isLineA) {
        const rightPerm = [2, 3, 0, 1, 5, 6, 7, 8, 9, 4];
        rightIdx = rightPerm[linePos];
      } else {
        rightIdx = lineBase + ((linePos + 3) % 10);
      }
      a1Idx = lineBase + ((linePos + 1) % 10);
      a2Idx = lineBase + ((linePos + 4) % 10);
    }

    return {
      cLeft,
      cRight: colRight[rightIdx],
      a1: arrOne[a1Idx],
      a2: arrTwo[a2Idx],
    };
  };

  const workingDates = buildSimulationWorkingDates();
  const productionLogs: ProductionLog[] = [];
  const dailyClosures: DailyClosure[] = [];
  const latestMachineQty = new Map<number, number>();

  workingDates.forEach((ymd, dIdx) => {
    const phase: 1 | 2 | 3 = ymd <= '2026-11-15' ? 1 : ymd <= '2026-11-30' ? 2 : 3;
    const isCurrentDay = ymd === SIMULATION_END_YMD;

    for (let mIdx = 0; mIdx < 20; mIdx += 1) {
      const num = mIdx + 1;
      const machineId = `maq-${String(num).padStart(2, '0')}`;
      const machineCode = `M-${String(num).padStart(2, '0')}`;
      const machineName = `Máquina ${String(num).padStart(2, '0')}`;
      const isLineA = mIdx < 10;
      const materialName = isLineA ? 'Material Padrão' : 'Aventais';
      const baseGoal = isLineA ? 3300 : 2200;
      const unitLabel = isLineA ? 'un' : 'aventais';

      // Paradas eventuais simuladas para criar variação real no mês (M-19 e M-20 com menos dias produtivos)
      const isIdleDay =
        (mIdx === 19 && dIdx % 5 === 2) ||
        (mIdx === 18 && dIdx % 7 === 4) ||
        (mIdx === 17 && dIdx % 9 === 5) ||
        (mIdx === 8 && dIdx === 18);

      if (isIdleDay) {
        if (isCurrentDay) latestMachineQty.set(mIdx, 0);
        continue;
      }

      const { cLeft, cRight, a1, a2 } = getTeamForMachinePhase(mIdx, phase);

      // Cálculo determinístico realista
      const wave = ((dIdx * 7 + mIdx * 3) % 9) - 4; // -4 a +4
      const maintWaitMinutes =
        isCurrentDay && mIdx === 8
          ? 120
          : !isCurrentDay && ((dIdx + mIdx) % 19 === 0)
          ? 30
          : 0;
      const goalDeduction =
        maintWaitMinutes === 120
          ? 800
          : maintWaitMinutes === 30
          ? Math.round((30 * baseGoal) / 495)
          : 0;
      const effectiveGoal = Math.max(0, baseGoal - goalDeduction);

      let qty: number;
      if (mIdx === 0 && phase === 1 && dIdx === 0) {
        // Exemplo clássico exato: Carlos + Marcos 3.300 no 1º turno
        qty = 3300;
      } else if (mIdx === 0 && phase === 2 && ymd === '2026-11-16') {
        // Exemplo clássico exato: Carlos + Roberto 3.300 na troca
        qty = 3300;
      } else if (isCurrentDay) {
        // Turno em andamento no dia 13/12
        qty = Math.round(effectiveGoal * (mIdx === 8 ? 0.62 : 0.78 + (mIdx % 3) * 0.06));
      } else {
        const eff = machineEfficiency[mIdx] + wave * 0.015;
        qty = Math.max(800, Math.round((effectiveGoal * eff) / 50) * 50);
      }

      const teamLabel = `${cLeft.name} / ${cRight.name} · ${a1.name} / ${a2.name}`;
      const coladorIds = [cLeft.id, cRight.id];
      const coladorNames = [cLeft.name, cRight.name];
      const operatorIds = [cLeft.id, cRight.id, a1.id, a2.id];
      const lotCode = `LT-${ymd.replace(/-/g, '').slice(4)}-${String(num).padStart(2, '0')}`;
      const createdAt = `${ymd}T${isCurrentDay ? '14:20:00.000Z' : '17:30:00.000Z'}`;

      productionLogs.unshift({
        id: `log-sim-${ymd}-${machineCode}`,
        orderId: machineId,
        opNumber: machineCode,
        productId: isLineA ? 'prod-1' : 'prod-5',
        productName: materialName,
        employeeId: cLeft.id,
        employeeName: teamLabel,
        operatorIds,
        coladorIds,
        coladorNames,
        materialName,
        dailyGoal: effectiveGoal,
        quantity: qty,
        lotCode,
        shift: 'Turno 1',
        date: ymd,
        machineCode,
        stationLabel: 'Coladores + Arremates',
        notes:
          maintWaitMinutes > 0
            ? `Turno com ${maintWaitMinutes} min aguardando manutenção`
            : `Produção consolidada · Fase ${phase}`,
        createdAt,
      });

      if (isCurrentDay) {
        latestMachineQty.set(mIdx, qty);
      } else {
        const pct = effectiveGoal > 0 ? Math.round((qty / effectiveGoal) * 100) : 100;
        dailyClosures.unshift({
          id: `close-sim-${ymd}-${machineCode}`,
          date: ymd,
          machineId,
          machineCode,
          machineName,
          materialName,
          dailyGoal: effectiveGoal,
          baseDailyGoal: baseGoal,
          maintenanceWaitMinutes: maintWaitMinutes,
          goalDeduction,
          quantity: qty,
          pct,
          achieved: qty >= effectiveGoal,
          teamLabel,
          coladorIds,
          coladorNames,
          source: 'manual',
          savedAt: `${ymd}T17:45:00.000Z`,
        });
      }
    }
  });

  // Montar as 20 máquinas com a escala atual (Fase 3) e produção do dia 13/12
  const machines: MachineUnit[] = Array.from({ length: 20 }, (_, mIdx) => {
    const num = mIdx + 1;
    const machineId = `maq-${String(num).padStart(2, '0')}`;
    const machineCode = `M-${String(num).padStart(2, '0')}`;
    const isLineA = mIdx < 10;
    const team = getTeamForMachinePhase(mIdx, 3);
    const isMaint = mIdx === 8; // M-09 em manutenção com 2h de espera (-800 na meta 3.300 => 2.500)
    const todayQty = latestMachineQty.get(mIdx) || 0;

    return {
      id: machineId,
      code: machineCode,
      name: `Máquina ${String(num).padStart(2, '0')}`,
      sector: isLineA ? 'Linha A · Confecção' : 'Linha B · Acabamento',
      status: isMaint ? 'Manutenção' : 'Em Operação',
      statusReason: isMaint ? 'Ajuste no tensionador de elástico (sem máquina reserva livre)' : undefined,
      statusUpdatedAt: isMaint ? `${SIMULATION_END_YMD}T13:15:00.000Z` : undefined,
      maintenanceWaitMinutes: isMaint ? 120 : undefined,
      activeOsId: isMaint ? 'os-sim-open-09' : undefined,
      activeOsNumber: isMaint ? 'OS-2026-0018' : undefined,
      producedQty: todayQty,
      savedQty: 0,
      lastResetDate: SIMULATION_END_YMD,
      productId: isLineA ? 'prod-1' : 'prod-5',
      materialName: isLineA ? 'Material Padrão' : 'Aventais',
      unitLabel: isLineA ? 'un' : 'aventais',
      dailyGoal: isLineA ? 3300 : 2200,
      coladores: [
        makeSlot(machineId, 'col-esq', 'Colador Esquerda', team.cLeft),
        makeSlot(machineId, 'col-dir', 'Colador Direita', team.cRight),
      ],
      arremates: [
        makeSlot(machineId, 'arr-1', 'Arremate 1', team.a1),
        makeSlot(machineId, 'arr-2', 'Arremate 2', team.a2),
      ],
    };
  });

  // Movimentações de troca de duplas registradas no histórico
  const teamMovements: TeamMovementRecord[] = [
    {
      id: 'mov-sim-02',
      teamKey: `col:${colLeft[0].id},${colRight[2].id}`,
      timestamp: '2026-12-01T07:05:00.000Z',
      eventType: 'Nova Mudança / Troca',
      fromMachineId: 'maq-03',
      fromMachineCode: 'M-03',
      fromMachineName: 'Máquina 03',
      toMachineId: 'maq-01',
      toMachineCode: 'M-01',
      toMachineName: 'Máquina 01',
      reason: 'Rodízio mensal de duplas entre máquinas da Linha A',
      members: [
        { slotLabel: 'Colador Direita', operatorId: colRight[2].id, operatorName: colRight[2].name },
      ],
      teamSummary: `Troca de dupla na M-01 · ${colLeft[0].name} + ${colRight[2].name}`,
    },
    {
      id: 'mov-sim-01',
      teamKey: `col:${colLeft[0].id},${colRight[1].id}`,
      timestamp: '2026-11-16T07:05:00.000Z',
      eventType: 'Nova Mudança / Troca',
      fromMachineId: 'maq-02',
      fromMachineCode: 'M-02',
      fromMachineName: 'Máquina 02',
      toMachineId: 'maq-01',
      toMachineCode: 'M-01',
      toMachineName: 'Máquina 01',
      reason: 'Reorganização quinzenal: Roberto passou a compor dupla com Carlos na M-01 e Marcos foi para M-02 com Fernanda',
      members: [
        { slotLabel: 'Colador Direita', operatorId: colRight[1].id, operatorName: colRight[1].name },
        { slotLabel: 'Colador Direita', operatorId: colRight[0].id, operatorName: colRight[0].name },
      ],
      teamSummary: `${colLeft[0].name} + ${colRight[1].name} (M-01) · ${colLeft[1].name} + ${colRight[0].name} (M-02)`,
    },
  ];

  // Ordens de Serviço de Manutenção simuladas (histórica + aberta atual na M-09)
  const maintenanceOrders: MaintenanceOrder[] = [
    {
      id: 'os-sim-open-09',
      osNumber: 'OS-2026-0018',
      machineId: 'maq-09',
      machineCode: 'M-09',
      machineName: 'Máquina 09',
      reason: 'Ajuste no tensionador de elástico (sem máquina reserva livre)',
      status: 'Aberta',
      openedAt: `${SIMULATION_END_YMD}T13:15:00.000Z`,
      teamLabel: `${machines[8].coladores.map((c) => c.operatorName).join(' / ')} · ${machines[8].arremates.map((a) => a.operatorName).join(' / ')}`,
    },
    {
      id: 'os-sim-closed-14',
      osNumber: 'OS-2026-0017',
      machineId: 'maq-14',
      machineCode: 'M-14',
      machineName: 'Máquina 14',
      reason: 'Troca de correia e calibração de ponto',
      status: 'Concluída',
      openedAt: '2026-11-24T09:10:00.000Z',
      closedAt: '2026-11-24T09:40:00.000Z',
      durationMinutes: 30,
      resolutionNote: 'Correia substituída e meta ajustada proporcionalmente (30 min)',
    },
  ];

  const history: HistoryEntry[] = [
    {
      id: 'hist-sim-init',
      timestamp: `${SIMULATION_END_YMD}T14:30:00.000Z`,
      type: 'Apontamento',
      reference: 'SIM-NOV-DEZ',
      description: `Cenário simulado carregado (${SIMULATION_RANGE_LABEL}): 20 máquinas × 4 postos (80 colaboradores) e trocas de dupla.`,
      responsible: 'Sistema Surgitextil',
    },
  ];

  db.employees = employees;
  db.machines = machines;
  db.productionLogs = productionLogs;
  db.dailyClosures = dailyClosures;
  db.teamMovements = teamMovements;
  db.maintenanceOrders = maintenanceOrders;
  db.history = history;
  db.lastResetPromptDate = SIMULATION_END_YMD;
  db.simulationInitialized = true;
  db.simulationStatus = {
    active: true,
    hasBackup: Boolean(db.simulationBackup),
    rangeLabel: SIMULATION_RANGE_LABEL,
    appliedAt: new Date().toISOString(),
  };
}
