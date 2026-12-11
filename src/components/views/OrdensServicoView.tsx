import { useMemo, useState } from 'react';
import { Download, Search, Wrench } from 'lucide-react';
import type { MachineUnit, MaintenanceOrder, MaintenanceOrderStatus } from '../../types';
import { exportToCsv, formatDateTime } from '../../utils/format';

interface OrdensServicoViewProps {
  maintenanceOrders: MaintenanceOrder[];
  machines: MachineUnit[];
}

function formatDuration(minutes?: number): string {
  if (minutes === undefined || minutes === null || Number.isNaN(minutes)) return 'Em andamento';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}min` : `${hrs}h`;
}

export function OrdensServicoView({ maintenanceOrders, machines }: OrdensServicoViewProps) {
  const [statusFilter, setStatusFilter] = useState<'Todas' | MaintenanceOrderStatus>('Todas');
  const [machineFilter, setMachineFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const sortedOrders = useMemo(
    () =>
      [...maintenanceOrders].sort(
        (a, b) =>
          (a.status === b.status ? 0 : a.status === 'Aberta' ? -1 : 1) ||
          b.openedAt.localeCompare(a.openedAt)
      ),
    [maintenanceOrders]
  );

  const openCount = useMemo(
    () => maintenanceOrders.filter((o) => o.status === 'Aberta').length,
    [maintenanceOrders]
  );

  const closedOrders = useMemo(
    () => maintenanceOrders.filter((o) => o.status === 'Concluída'),
    [maintenanceOrders]
  );

  const avgDurationMinutes = useMemo(() => {
    const valid = closedOrders.filter((o) => typeof o.durationMinutes === 'number');
    if (valid.length === 0) return null;
    const sum = valid.reduce((acc, o) => acc + (o.durationMinutes || 0), 0);
    return Math.round(sum / valid.length);
  }, [closedOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedOrders.filter((o) => {
      if (statusFilter !== 'Todas' && o.status !== statusFilter) return false;
      if (machineFilter !== 'ALL' && o.machineCode !== machineFilter) return false;
      if (q) {
        const haystack = [
          o.osNumber,
          o.machineCode,
          o.machineName,
          o.reason,
          o.teamLabel || '',
          o.reallocatedToCode || '',
          o.reallocatedToName || '',
          o.resolutionNote || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [sortedOrders, statusFilter, machineFilter, search]);

  const handleExportCsv = () => {
    exportToCsv(
      `surgitextil_ordens_servico_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Nº OS',
        'Status',
        'Abertura',
        'Máquina',
        'Código',
        'Motivo',
        'Equipe',
        'Remanejado Para',
        'Encerramento',
        'Duração',
        'Observação de Encerramento',
      ],
      filteredOrders.map((o) => [
        o.osNumber,
        o.status,
        formatDateTime(o.openedAt),
        o.machineName,
        o.machineCode,
        o.reason,
        o.teamLabel || '—',
        o.reallocatedToCode ? `${o.reallocatedToName || ''} (${o.reallocatedToCode})` : '—',
        o.closedAt ? formatDateTime(o.closedAt) : 'Em aberto',
        o.status === 'Concluída' ? formatDuration(o.durationMinutes) : 'Em andamento',
        o.resolutionNote || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <Wrench className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Ordens de Serviço (OS)</h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Geradas automaticamente ao colocar máquinas em Manutenção e encerradas ao retornar à operação (
              {filteredOrders.length} {filteredOrders.length === 1 ? 'registro' : 'registros'})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredOrders.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar OS CSV
        </button>
      </div>

      {/* Faixa de Resumo em Linha Única */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">OS Abertas</div>
            <div
              className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                openCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {openCount}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Em manutenção</span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">OS Concluídas</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-emerald-700 tabular-nums">
              {closedOrders.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Encerradas</span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Total de OS</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
              {maintenanceOrders.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Histórico geral</span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Duração Média</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-blue-700 tabular-nums">
              {avgDurationMinutes !== null ? formatDuration(avgDurationMinutes) : '—'}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Manutenções concluídas</span>
        </div>
      </section>

      {/* Filtros */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 xl:flex-row xl:items-center">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['Todas', 'Aberta', 'Concluída'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'Todas' ? 'Todas' : st === 'Aberta' ? 'Abertas' : 'Concluídas'}
              </button>
            ))}
          </div>

          <select
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
            aria-label="Filtrar ordens de serviço por máquina"
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Todas as Máquinas</option>
            {machines.map((m) => (
              <option key={m.id} value={m.code}>
                {m.name} ({m.code})
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full xl:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nº OS, máquina, motivo ou equipe..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela de Ordens de Serviço */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Nº OS</th>
                <th className="px-4 py-3">Abertura</th>
                <th className="px-4 py-3">Máquina</th>
                <th className="px-4 py-3">Motivo da Manutenção</th>
                <th className="px-4 py-3">Equipe / Remanejamento</th>
                <th className="px-4 py-3">Encerramento / Duração</th>
                <th className="px-6 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-500">
                    Nenhuma Ordem de Serviço registrada para os filtros aplicados. Ao colocar uma máquina em
                    Manutenção no Controle de Produção, uma OS é aberta automaticamente aqui.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((os) => (
                  <tr key={os.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {os.osNumber}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(os.openedAt)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{os.machineName}</span>
                      <span className="ml-2 font-mono text-xs text-slate-400">{os.machineCode}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      <div className="font-medium text-slate-800">{os.reason}</div>
                      {os.resolutionNote && (
                        <div className="mt-0.5 text-[11px] text-slate-500">{os.resolutionNote}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <div>{os.teamLabel || 'Sem equipe alocada'}</div>
                      {os.reallocatedToCode && (
                        <div className="mt-0.5 font-mono text-[11px] text-blue-700">
                          Equipe remanejada → {os.reallocatedToName} ({os.reallocatedToCode})
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {os.status === 'Concluída' && os.closedAt ? (
                        <div>
                          <div>{formatDateTime(os.closedAt)}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            Duração: {formatDuration(os.durationMinutes)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-amber-700">Em aberto</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                      <span className={os.status === 'Aberta' ? 'text-amber-700' : 'text-emerald-700'}>
                        {os.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
