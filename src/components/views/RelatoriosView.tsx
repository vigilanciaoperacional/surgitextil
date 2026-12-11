import { useState } from 'react';
import { ArrowLeft, Calendar, Download, Printer } from 'lucide-react';
import type { SugirtextilDatabase } from '../../types';
import { exportToCsv, formatDate, formatDateTime, formatNumber } from '../../utils/format';
import {
  computeMachineDailyGoals,
  computeMachineWeeklyStats,
  getCurrentWeekRange,
  getLocalYmd,
  getMaterialUnitLabel,
} from '../../utils/productionAnalytics';

interface RelatoriosViewProps {
  db: SugirtextilDatabase;
}

type DatePreset = 'este-mes' | 'hoje' | 'esta-semana' | 'semanal' | 'mensal' | 'personalizado';

function getCurrentMonthStartYmd(): string {
  const today = getLocalYmd(0);
  return `${today.slice(0, 8)}01`;
}

function enumerateDays(startYmd: string, endYmd: string): string[] {
  const result: string[] = [];
  const start = new Date(`${startYmd}T12:00:00`);
  const end = new Date(`${endYmd}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return result;
  const cursor = new Date(start);
  while (cursor <= end && result.length < 35) {
    result.push(
      `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`
    );
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

function getRankTone(idx: number): string {
  if (idx === 0) return 'text-amber-600';
  if (idx === 1) return 'text-slate-700';
  return 'text-slate-500';
}

export function RelatoriosView({ db }: RelatoriosViewProps) {
  const [preset, setPreset] = useState<DatePreset>('este-mes');
  const [startDate, setStartDate] = useState(() => getCurrentMonthStartYmd());
  const [endDate, setEndDate] = useState(() => getLocalYmd(0));
  const [selectedMachine, setSelectedMachine] = useState<string>('ALL');

  const applyPreset = (next: Exclude<DatePreset, 'personalizado'>) => {
    setPreset(next);
    if (next === 'este-mes') {
      setStartDate(getCurrentMonthStartYmd());
      setEndDate(getLocalYmd(0));
    } else if (next === 'hoje') {
      const d = getLocalYmd(0);
      setStartDate(d);
      setEndDate(d);
    } else if (next === 'esta-semana') {
      const { startYmd, endYmd } = getCurrentWeekRange();
      setStartDate(startYmd);
      setEndDate(endYmd);
    } else if (next === 'semanal') {
      setStartDate(getLocalYmd(-6));
      setEndDate(getLocalYmd(0));
    } else {
      setStartDate(getLocalYmd(-29));
      setEndDate(getLocalYmd(0));
    }
  };

  const [rangeStart, rangeEnd] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
  const isSingleDay = rangeStart === rangeEnd;

  const dateFilteredLogs = db.productionLogs.filter((l) => {
    const ymd = l.date.slice(0, 10);
    return ymd >= rangeStart && ymd <= rangeEnd;
  });

  const periodLogs =
    selectedMachine === 'ALL'
      ? dateFilteredLogs
      : dateFilteredLogs.filter((l) => l.machineCode === selectedMachine);

  const periodClosures = (db.dailyClosures || [])
    .filter((c) => {
      const ymd = c.date.slice(0, 10);
      const matchDate = ymd >= rangeStart && ymd <= rangeEnd;
      const matchMachine = selectedMachine === 'ALL' || c.machineCode === selectedMachine;
      return matchDate && matchMachine;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.savedAt.localeCompare(a.savedAt));

  const selectedMachineObj =
    selectedMachine === 'ALL' ? null : db.machines.find((m) => m.code === selectedMachine) || null;

  const totalProduced = periodLogs.reduce((acc, l) => acc + l.quantity, 0);
  const totalClosuresQty = periodClosures.reduce((acc, c) => acc + c.quantity, 0);

  const goalTargetYmd = isSingleDay ? rangeStart : getLocalYmd(0);
  const machineDailyGoals = computeMachineDailyGoals(db.productionLogs, db.machines, goalTargetYmd);
  const selectedMachineGoal = selectedMachineObj
    ? machineDailyGoals.find((g) => g.machineId === selectedMachineObj.id) || null
    : null;
  const achievedGoalsCount = machineDailyGoals.filter((g) => g.achieved).length;

  // Estatísticas e ranking Top 3 Máquinas
  const machineStats = computeMachineWeeklyStats(db.productionLogs, db.machines, rangeStart, rangeEnd);
  const machineSummaryRows = machineStats.rows;
  const top3Machines = machineStats.top3;
  const activeMachinesCount = machineSummaryRows.filter((m) => m.produced > 0).length;
  const maxTopMachine = Math.max(1, ...top3Machines.map((m) => m.produced));

  // Quando uma máquina específica está selecionada: resumo diário + lista detalhada
  const machineDailyMap = new Map<string, { date: string; logsCount: number; lots: string[]; produced: number }>();
  if (selectedMachine !== 'ALL') {
    for (const log of periodLogs) {
      const ymd = log.date.slice(0, 10);
      const curr = machineDailyMap.get(ymd) || {
        date: ymd,
        logsCount: 0,
        lots: [],
        produced: 0,
      };
      curr.logsCount += 1;
      curr.produced += log.quantity;
      if (log.lotCode && !curr.lots.includes(log.lotCode)) {
        curr.lots.push(log.lotCode);
      }
      machineDailyMap.set(ymd, curr);
    }
  }
  const machineDailyRows = Array.from(machineDailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  const machineDetailLogs =
    selectedMachine !== 'ALL'
      ? [...periodLogs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      : [];

  // Série para o gráfico comparativo
  const buckets = (() => {
    if (selectedMachine === 'ALL' && isSingleDay) {
      const machineMap = new Map<string, number>();
      for (const log of periodLogs) {
        const key = log.machineCode || log.opNumber || 'Geral';
        machineMap.set(key, (machineMap.get(key) || 0) + log.quantity);
      }
      return Array.from(machineMap.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 7);
    }

    const days = enumerateDays(rangeStart, rangeEnd);
    if (days.length > 0 && days.length <= 14) {
      const sliced = days.slice(-7);
      return sliced.map((ymd) => {
        const [, mm, dd] = ymd.split('-');
        return {
          label: `${dd}/${mm}`,
          value: periodLogs.filter((l) => l.date.slice(0, 10) === ymd).reduce((acc, l) => acc + l.quantity, 0),
        };
      });
    }

    const endDt = new Date(`${rangeEnd}T12:00:00`);
    return [0, 1, 2, 3].map((wk) => {
      const wStart = new Date(endDt);
      wStart.setDate(wStart.getDate() - (3 - wk) * 7 - 6);
      const wEnd = new Date(endDt);
      wEnd.setDate(wEnd.getDate() - (3 - wk) * 7);
      const sYmd = `${wStart.getFullYear()}-${String(wStart.getMonth() + 1).padStart(2, '0')}-${String(wStart.getDate()).padStart(2, '0')}`;
      const eYmd = `${wEnd.getFullYear()}-${String(wEnd.getMonth() + 1).padStart(2, '0')}-${String(wEnd.getDate()).padStart(2, '0')}`;
      return {
        label: `Sem ${wk + 1}`,
        value: periodLogs
          .filter((l) => l.date.slice(0, 10) >= sYmd && l.date.slice(0, 10) <= eYmd)
          .reduce((acc, l) => acc + l.quantity, 0),
      };
    });
  })();

  const maxBucket = Math.max(1, ...buckets.map((b) => b.value));
  const rangeLabel = isSingleDay ? formatDate(rangeStart) : `${formatDate(rangeStart)} a ${formatDate(rangeEnd)}`;

  const handleExport = () => {
    if (selectedMachine !== 'ALL') {
      exportToCsv(
        `surgitextil_${selectedMachine}_${rangeStart}_a_${rangeEnd}.csv`,
        ['Data', 'Registro', 'Máquina', 'Material', 'Equipe / Responsável', 'Lote', 'Observação', 'Quantidade'],
        machineDetailLogs.map((l) => [
          formatDate(l.date),
          formatDateTime(l.createdAt),
          l.machineCode || selectedMachine,
          l.materialName || l.productName || '—',
          l.employeeName,
          l.lotCode || '—',
          l.notes || '',
          l.quantity,
        ])
      );
      return;
    }

    exportToCsv(
      `surgitextil_maquinas_${rangeStart}_a_${rangeEnd}.csv`,
      [
        'Posição',
        'Máquina',
        'Código',
        'Material',
        'Meta Diária',
        'Coladores Atuais',
        'Apontamentos',
        'Total Produzido',
      ],
      machineSummaryRows.map((m, idx) => [
        `${idx + 1}º`,
        m.name,
        m.code,
        m.materialName,
        m.dailyGoal,
        m.coladoresNames.join(' / ') || '—',
        m.logsCount,
        m.produced,
      ])
    );
  };

  const handleExportClosures = () => {
    exportToCsv(
      `surgitextil_fechamentos_${rangeStart}_a_${rangeEnd}.csv`,
      ['Data', 'Salvo em', 'Máquina', 'Código', 'Material', 'Equipe', 'Produzido', 'Meta Diária', '% Meta', 'Origem'],
      periodClosures.map((c) => [
        formatDate(c.date),
        formatDateTime(c.savedAt),
        c.machineName,
        c.machineCode,
        c.materialName,
        c.teamLabel || '—',
        c.quantity,
        c.dailyGoal,
        `${c.pct}%`,
        c.source === 'auto-reset' ? 'Salvo ao zerar' : 'Fechamento manual',
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Relatórios de Produção</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Produção por máquina, metas e fechamentos oficiais com filtro mensal e exportação
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            {selectedMachine === 'ALL' ? 'Exportar Máquinas CSV' : `Exportar ${selectedMachine} CSV`}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir
          </button>
        </div>
      </div>

      {/* Barra de Filtros: Atalhos + Datas + Máquina */}
      <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 xl:flex-row xl:items-center xl:justify-between no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {([
              { id: 'este-mes', label: 'Este mês' },
              { id: 'hoje', label: 'Hoje' },
              { id: 'esta-semana', label: 'Esta semana' },
              { id: 'semanal', label: '7 dias' },
              { id: 'mensal', label: '30 dias' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => applyPreset(tab.id)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preset === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="hidden h-4 w-4 text-slate-400 sm:inline" />
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>De</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPreset('personalizado');
                }}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <span>Até</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPreset('personalizado');
                }}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="report-machine-select" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Máquina:
          </label>
          <select
            id="report-machine-select"
            value={selectedMachine}
            onChange={(e) => setSelectedMachine(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Todas as Máquinas</option>
            {db.machines.map((m) => (
              <option key={m.id} value={m.code}>
                {m.name} ({m.code})
              </option>
            ))}
          </select>
          {selectedMachine !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedMachine('ALL')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ver todas
            </button>
          )}
        </div>
      </section>

      {/* Resumo do Filtro Ativo */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            {selectedMachineObj ? `Produzido na ${selectedMachineObj.name}` : 'Volume Produzido no Período'}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {formatNumber(totalProduced, 0)} un
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">{rangeLabel}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">
            {selectedMachineObj ? 'Dias e Lançamentos' : 'Máquinas com Produção'}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {selectedMachineObj ? `${periodLogs.length} apont.` : `${activeMachinesCount} / ${db.machines.length}`}
          </div>
          <p className="mt-1 truncate text-xs text-slate-500 tabular-nums">
            {selectedMachineObj
              ? `${machineDailyRows.length} dia(s) com apontamento`
              : top3Machines[0]
              ? `1ª colocada: ${top3Machines[0].name} (${top3Machines[0].code})`
              : `${periodLogs.length} apontamentos contabilizados`}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Fechamentos Salvos no Período</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatNumber(totalClosuresQty, 0)} un
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {periodClosures.length} fechamento(s) oficial(is)
          </p>
        </div>
      </section>

      {/* Meta Diária Independente por Máquina e Grupo */}
      {selectedMachineObj && selectedMachineGoal ? (
        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Meta Diária do Grupo — {selectedMachineGoal.machineName} ({selectedMachineGoal.machineCode}) ·{' '}
                {formatDate(goalTargetYmd)}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {selectedMachineGoal.materialName} · Colagem: {selectedMachineGoal.coladoresLabel || '—'} · Arremate:{' '}
                {selectedMachineGoal.arrematesLabel || '—'}
              </p>
            </div>
            <div className="shrink-0 font-mono text-sm tabular-nums whitespace-nowrap">
              <span className={`font-semibold ${selectedMachineGoal.achieved ? 'text-emerald-700' : 'text-blue-700'}`}>
                {formatNumber(selectedMachineGoal.produced, 0)}
              </span>
              <span className="text-slate-400">
                {' '}
                / {formatNumber(selectedMachineGoal.dailyGoal, 0)} {selectedMachineGoal.unitLabel}
              </span>
              <span
                className={`ml-2 font-semibold ${
                  selectedMachineGoal.achieved ? 'text-emerald-700' : 'text-slate-800'
                }`}
              >
                {selectedMachineGoal.pct}%
              </span>
            </div>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                selectedMachineGoal.achieved ? 'bg-emerald-600' : 'bg-blue-700'
              }`}
              style={{ width: `${selectedMachineGoal.barPct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 tabular-nums">
            <span>{selectedMachineGoal.logsCount} apontamento(s) neste dia apenas nesta máquina</span>
            <span>
              {selectedMachineGoal.achieved
                ? 'Meta diária do grupo atingida'
                : `Faltam ${formatNumber(selectedMachineGoal.remaining, 0)} ${selectedMachineGoal.unitLabel}`}
            </span>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Metas Diárias por Máquina e Grupo ({formatDate(goalTargetYmd)})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Desempenho individual de cada máquina com seu grupo (Colagem + Arremate), sem soma entre máquinas
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
              {achievedGoalsCount} / {db.machines.length} meta(s) batida(s)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Máquina</th>
                  <th className="px-4 py-3">Grupo (Colagem · Arremate)</th>
                  <th className="px-4 py-3">Material</th>
                  <th className="px-4 py-3 text-right">Produzido / Meta</th>
                  <th className="px-6 py-3">Progresso no Dia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {machineDailyGoals.map((goal) => (
                  <tr
                    key={goal.machineId}
                    onClick={() => setSelectedMachine(goal.machineCode)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/40"
                  >
                    <td className="px-6 py-3 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{goal.machineName}</span>
                      <span className="ml-2 font-mono text-xs text-slate-400">{goal.machineCode}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="truncate max-w-xs">
                        <span className="font-medium text-slate-700">Col:</span> {goal.coladoresLabel || '—'}
                      </div>
                      <div className="truncate max-w-xs text-slate-500">
                        <span className="font-medium text-slate-600">Arr:</span> {goal.arrematesLabel || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{goal.materialName}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className={`font-semibold ${goal.achieved ? 'text-emerald-700' : 'text-blue-700'}`}>
                        {formatNumber(goal.produced, 0)}
                      </span>
                      <span className="text-slate-400">
                        {' '}
                        / {formatNumber(goal.dailyGoal, 0)} {goal.unitLabel}
                      </span>
                    </td>
                    <td className="px-6 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${goal.achieved ? 'bg-emerald-600' : 'bg-blue-700'}`}
                            style={{ width: `${goal.barPct}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            goal.achieved ? 'text-emerald-700' : 'text-slate-700'
                          }`}
                        >
                          {goal.pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Fechamentos Oficiais Salvos no Período */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Fechamentos Oficiais Salvos{selectedMachineObj ? ` — ${selectedMachineObj.name}` : ''}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Registros consolidados pelo botão Salvar ou gravados automaticamente antes de zerar ({rangeLabel})
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {periodClosures.length} fechamento(s)
            </span>
            {periodClosures.length > 0 && (
              <button
                type="button"
                onClick={handleExportClosures}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 no-print"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar Fechamentos CSV
              </button>
            )}
          </div>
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
              {periodClosures.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                    Nenhum fechamento oficial salvo neste período.
                  </td>
                </tr>
              ) : (
                periodClosures.map((c) => {
                  const unitLabel = getMaterialUnitLabel(c.materialName || 'Material Padrão');
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">{formatDate(c.date)}</div>
                        <div className="text-[11px] text-slate-400">{formatDateTime(c.savedAt)}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-medium text-slate-900">{c.machineName}</span>
                        <span className="ml-2 font-mono text-xs text-slate-400">{c.machineCode}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{c.materialName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{c.teamLabel || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={`font-semibold ${c.achieved ? 'text-emerald-700' : 'text-blue-700'}`}>
                          {formatNumber(c.quantity, 0)}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          / {formatNumber(c.dailyGoal, 0)} {unitLabel}
                        </span>
                        <span className={`ml-2 font-semibold ${c.achieved ? 'text-emerald-700' : 'text-slate-700'}`}>
                          {c.pct}%
                        </span>
                      </td>
                      <td className="px-6 py-3 text-xs whitespace-nowrap">
                        <span className={c.source === 'auto-reset' ? 'font-medium text-amber-700' : 'font-medium text-emerald-700'}>
                          {c.source === 'auto-reset' ? 'Salvo ao zerar' : 'Fechamento manual'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top 3 Máquinas que Mais Produzem */}
      {selectedMachine === 'ALL' && (
        <section className="flex flex-col rounded-lg border border-slate-200 bg-white">
          <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Top 3 Máquinas que Mais Produzem</h3>
              <p className="mt-0.5 text-xs text-slate-500">Ranking por volume produzido · {rangeLabel}</p>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
              {top3Machines.length} de {db.machines.length}
            </span>
          </div>

          {top3Machines.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-6 py-10 text-center text-sm text-slate-500">
              Sem produção registrada em máquinas neste período.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {top3Machines.map((m, idx) => {
                const barPct = Math.max(8, Math.round((m.produced / maxTopMachine) * 100));
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMachine(m.code)}
                    className="w-full px-6 py-4 text-left transition-colors hover:bg-slate-50/80"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex min-w-0 items-baseline gap-3">
                        <span className={`font-mono text-base font-bold tabular-nums ${getRankTone(idx)}`}>
                          {idx + 1}º
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900">{m.name}</span>
                            <span className="font-mono text-xs text-slate-400">{m.code}</span>
                          </div>
                          <div className="mt-0.5 truncate text-xs text-slate-500">
                            {m.materialName}
                            <span aria-hidden="true"> · </span>
                            <span>{m.logsCount} apont.</span>
                            {m.coladoresNames.length > 0 && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>Coladores: {m.coladoresNames.join(' / ')}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono text-sm font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatNumber(m.produced, 0)} un
                      </div>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-blue-700" style={{ width: `${barPct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Gráfico Comparativo */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h3 className="text-base font-semibold text-slate-900">
          {selectedMachineObj
            ? `Evolução Diária — ${selectedMachineObj.name} (${rangeLabel})`
            : isSingleDay
            ? `Produção por Máquina — ${formatDate(rangeStart)}`
            : `Distribuição da Produção — ${rangeLabel}`}
        </h3>
        {buckets.length === 0 ? (
          <div className="mt-6 flex h-36 items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/50 text-sm text-slate-500">
            Sem apontamentos registrados neste filtro.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-7" style={{ minHeight: 180 }}>
            {buckets.map((b) => {
              const pct = b.value > 0 ? Math.max(10, Math.round((b.value / maxBucket) * 100)) : 4;
              return (
                <div key={b.label} className="flex flex-col items-center justify-end gap-2">
                  <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                    {formatNumber(b.value, 0)}
                  </span>
                  <div className="flex h-32 w-full max-w-[72px] items-end rounded-md bg-slate-100 p-1">
                    <div
                      className={`w-full rounded-sm ${b.value > 0 ? 'bg-blue-700' : 'bg-slate-200'}`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs text-slate-500">{b.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Visão Separada da Máquina Selecionada OU Produção por Máquina no Período */}
      {selectedMachineObj ? (
        <section className="space-y-5">
          {/* Total por Dia da Máquina */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Total por Dia — {selectedMachineObj.name} ({selectedMachineObj.code})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">Consolidado diário no período {rangeLabel}</p>
              </div>
              <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                Total: {formatNumber(totalProduced, 0)} un
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3">Data</th>
                    <th className="px-4 py-3 text-right">Apontamentos</th>
                    <th className="px-4 py-3">Lotes</th>
                    <th className="px-4 py-3">Meta Diária ({formatNumber(selectedMachineObj.dailyGoal || 3300, 0)})</th>
                    <th className="px-6 py-3 text-right">Total Produzido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {machineDailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                        Nenhum apontamento encontrado para {selectedMachineObj.name} entre {rangeLabel}.
                      </td>
                    </tr>
                  ) : (
                    machineDailyRows.map((day) => {
                      const dayGoal = selectedMachineObj.dailyGoal || 3300;
                      const dayPct = dayGoal > 0 ? Math.round((day.produced / dayGoal) * 100) : 0;
                      const dayBarPct = Math.min(100, Math.max(0, dayPct));
                      const dayAchieved = dayGoal > 0 && day.produced >= dayGoal;
                      const unitLabel = getMaterialUnitLabel(selectedMachineObj.materialName || 'Material Padrão');
                      return (
                        <tr key={day.date} className="hover:bg-slate-50/70">
                          <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                            {formatDate(day.date)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                            {day.logsCount}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700">
                            {day.lots.length > 0 ? day.lots.join(', ') : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${dayAchieved ? 'bg-emerald-600' : 'bg-blue-700'}`}
                                  style={{ width: `${dayBarPct}%` }}
                                />
                              </div>
                              <span
                                className={`font-mono text-xs font-semibold tabular-nums ${
                                  dayAchieved ? 'text-emerald-700' : 'text-slate-700'
                                }`}
                              >
                                {dayPct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-3 text-right font-mono font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                            {formatNumber(day.produced, 0)} {unitLabel}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lista Detalhada de Apontamentos da Máquina */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Apontamentos Detalhados — {selectedMachineObj.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Cada lançamento registrado com data, equipe (Colagem e Arremate), lote e quantidade
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3">Data / Registro</th>
                    <th className="px-4 py-3">Equipe</th>
                    <th className="px-4 py-3">Lote</th>
                    <th className="px-4 py-3">Observação</th>
                    <th className="px-6 py-3 text-right">Qtd. Produzida</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {machineDetailLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                        Sem lançamentos individuais no período selecionado.
                      </td>
                    </tr>
                  ) : (
                    machineDetailLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          <div>{formatDate(log.date)}</div>
                          <div className="text-[11px] text-slate-400">{formatDateTime(log.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-800">{log.employeeName}</td>
                        <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                          {log.lotCode || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{log.notes || '—'}</td>
                        <td className="px-6 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                          +{formatNumber(log.quantity, 0)} un
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Produção por Máquina no Período</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Clique em qualquer máquina para ver a produção por dia e os apontamentos detalhados
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">{rangeLabel}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Pos.</th>
                  <th className="px-4 py-3">Máquina</th>
                  <th className="px-4 py-3">Material / Meta</th>
                  <th className="px-4 py-3">Coladores Atuais</th>
                  <th className="px-4 py-3 text-right">Apont.</th>
                  <th className="px-6 py-3 text-right">Total Produzido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {machineSummaryRows.map((m, idx) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMachine(m.code)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/40"
                  >
                    <td className="px-6 py-3 font-mono text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                      {idx + 1}º
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{m.name}</span>
                      <span className="ml-2 font-mono text-xs text-slate-400">{m.code}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      <span>{m.materialName}</span>
                      <span className="ml-1.5 font-mono text-slate-400 tabular-nums">
                        ({formatNumber(m.dailyGoal, 0)}/dia)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.coladoresNames.length > 0 ? m.coladoresNames.join(' / ') : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {m.logsCount}
                    </td>
                    <td
                      className={`px-6 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        m.produced > 0 ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    >
                      {formatNumber(m.produced, 0)} un
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
