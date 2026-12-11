import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Download, Search } from 'lucide-react';
import type { Employee, TeamMovementEventType, TeamMovementRecord } from '../../types';
import { exportToCsv, formatDateTime, formatNumber } from '../../utils/format';
import { consolidateTeamMovements } from '../../utils/teamMovements';

interface HistoricoMovimentacoesViewProps {
  teamMovements: TeamMovementRecord[];
  employees: Employee[];
}

const MOVEMENT_EVENT_TEXT_COLOR: Record<TeamMovementEventType, string> = {
  'Saída por Manutenção': 'text-amber-700',
  'Retorno à Máquina Original': 'text-emerald-700',
  'Nova Mudança / Troca': 'text-blue-700',
};

export function HistoricoMovimentacoesView({ teamMovements, employees }: HistoricoMovimentacoesViewProps) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('Todos');
  const [movementEventFilter, setMovementEventFilter] = useState<'Todas' | TeamMovementEventType>('Todas');
  const [search, setSearch] = useState('');
  const [expandedTeamTrailKey, setExpandedTeamTrailKey] = useState<string | null>(null);

  const consolidatedTrails = useMemo(() => consolidateTeamMovements(teamMovements), [teamMovements]);

  const filteredTrails = useMemo(() => {
    const q = search.trim().toLowerCase();
    return consolidatedTrails.filter((trail) => {
      if (selectedEmployeeId !== 'Todos') {
        const involvesEmployee =
          trail.members.some((m) => m.operatorId === selectedEmployeeId) ||
          trail.steps.some((step) => step.members.some((m) => m.operatorId === selectedEmployeeId));
        if (!involvesEmployee) return false;
      }
      if (
        movementEventFilter !== 'Todas' &&
        trail.latestEventType !== movementEventFilter &&
        !trail.steps.some((step) => step.eventType === movementEventFilter)
      ) {
        return false;
      }
      if (q) {
        const stepHaystack = trail.steps
          .map(
            (step) =>
              `${step.fromMachineCode} ${step.fromMachineName} ${step.toMachineCode} ${step.toMachineName} ${step.reason}`
          )
          .join(' ');
        const memberHaystack = trail.members.map((m) => `${m.operatorName} ${m.slotLabel}`).join(' ');
        const haystack =
          `${trail.pathLabel} ${trail.teamSummary} ${trail.latestReason} ${memberHaystack} ${stepHaystack}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [consolidatedTrails, selectedEmployeeId, movementEventFilter, search]);

  const handleExportCsv = () => {
    exportToCsv(
      `surgitextil_movimentacoes_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Última Atualização', 'Equipe', 'Último Evento', 'Percurso', 'Etapas', 'Qtd. Movida', 'Último Motivo'],
      filteredTrails.map((trail) => [
        formatDateTime(trail.latestTimestamp),
        trail.teamSummary,
        trail.latestEventType,
        trail.pathLabel || '—',
        trail.steps.length,
        trail.latestTransferredQty || 0,
        trail.latestReason,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <ArrowRightLeft className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Histórico de Movimentação</h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Registra apenas trocas de equipe entre máquinas, saídas por manutenção e retornos ({filteredTrails.length}{' '}
              {filteredTrails.length === 1 ? 'equipe' : 'equipes'}). Fechamentos do botão Salvar ficam em Controle de Produção e Relatórios.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredTrails.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar Movimentações CSV
        </button>
      </div>

      {/* Filtros */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 xl:flex-row xl:items-center">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            aria-label="Filtrar movimentações por colaborador"
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="Todos">Todos os colaboradores</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.badge})
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(
              ['Todas', 'Saída por Manutenção', 'Retorno à Máquina Original', 'Nova Mudança / Troca'] as const
            ).map((ev) => (
              <button
                key={ev}
                type="button"
                onClick={() => setMovementEventFilter(ev)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  movementEventFilter === ev
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ev === 'Todas'
                  ? 'Todas'
                  : ev === 'Saída por Manutenção'
                  ? 'Saídas'
                  : ev === 'Retorno à Máquina Original'
                  ? 'Retornos'
                  : 'Novas Mudanças'}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full xl:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar máquina, percurso, nome ou motivo..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela em Fila Única */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Última Atualização</th>
                <th className="px-4 py-3">Colaborador / Equipe</th>
                <th className="px-4 py-3">Último Evento</th>
                <th className="px-4 py-3">Percurso</th>
                <th className="px-4 py-3 text-right">Qtd. Movida</th>
                <th className="px-6 py-3">Motivo / Etapas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTrails.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                    Nenhuma movimentação de equipe entre máquinas registrada. Esta aba registra apenas saídas por
                    manutenção, retornos e trocas — fechamentos do botão Salvar ficam em Fechamentos Oficiais.
                  </td>
                </tr>
              ) : (
                filteredTrails.map((trail) => {
                  const selectedMembers =
                    selectedEmployeeId === 'Todos'
                      ? trail.members
                      : trail.members.filter((m) => m.operatorId === selectedEmployeeId);
                  const isExpanded = expandedTeamTrailKey === trail.teamKey;
                  const hasMultipleSteps = trail.steps.length > 1;

                  return (
                    <React.Fragment key={trail.teamKey}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          <div>{formatDateTime(trail.latestTimestamp)}</div>
                          {hasMultipleSteps && (
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {trail.steps.length} etapas registradas
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {selectedEmployeeId === 'Todos' ? (
                            <div className="text-xs text-slate-700">{trail.teamSummary}</div>
                          ) : (
                            <div className="space-y-0.5">
                              {selectedMembers.map((member, idx) => (
                                <div key={`${trail.teamKey}-${member.slotLabel}-${idx}`} className="text-xs">
                                  <span className="font-medium text-slate-900">{member.operatorName}</span>
                                  <span className="ml-1.5 text-slate-500">· {member.slotLabel}</span>
                                </div>
                              ))}
                              <div className="text-[11px] text-slate-400">{trail.teamSummary}</div>
                            </div>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                            MOVEMENT_EVENT_TEXT_COLOR[trail.latestEventType]
                          }`}
                        >
                          {trail.latestEventType}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {trail.pathLabel || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                          {trail.latestTransferredQty && trail.latestTransferredQty > 0
                            ? `${formatNumber(trail.latestTransferredQty, 0)} un`
                            : '—'}
                        </td>
                        <td className="px-6 py-3 text-xs text-slate-600">
                          <div>{trail.latestReason}</div>
                          {hasMultipleSteps && (
                            <button
                              type="button"
                              onClick={() => setExpandedTeamTrailKey(isExpanded ? null : trail.teamKey)}
                              className="mt-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                            >
                              {isExpanded ? 'Ocultar etapas' : `Ver ${trail.steps.length} etapas`}
                            </button>
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/60">
                          <td colSpan={6} className="px-6 py-3">
                            <div className="divide-y divide-slate-200/70 rounded-md border border-slate-200 bg-white px-4 py-1.5">
                              {trail.steps.map((step, index) => (
                                <div
                                  key={step.id}
                                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-1.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-baseline gap-x-2">
                                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                      #{index + 1} · {formatDateTime(step.timestamp)}
                                    </span>
                                    <span className={`font-semibold ${MOVEMENT_EVENT_TEXT_COLOR[step.eventType]}`}>
                                      {step.eventType}
                                    </span>
                                    <span className="font-mono font-medium text-slate-800">
                                      {step.fromMachineCode === step.toMachineCode
                                        ? `${step.fromMachineCode} (manutenção)`
                                        : `${step.fromMachineCode} → ${step.toMachineCode}`}
                                    </span>
                                  </div>
                                  <div className="flex items-baseline gap-3 text-slate-600">
                                    <span>{step.reason}</span>
                                    {step.transferredQty && step.transferredQty > 0 ? (
                                      <span className="font-mono font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                                        {formatNumber(step.transferredQty, 0)} un
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
