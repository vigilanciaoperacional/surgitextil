import { useMemo, useState } from 'react';
import { Factory, Search } from 'lucide-react';
import type { Employee, MachineStatus, MachineUnit } from '../../types';
import { formatNumber } from '../../utils/format';
import { computeMaintenanceGoalInfo, formatWaitDuration } from '../../utils/productionAnalytics';

interface ProducaoEquipeViewProps {
  machines: MachineUnit[];
  employees: Employee[];
}

function MachineBoardStatusText({ status }: { status: MachineStatus }) {
  if (status === 'Em Operação') {
    return <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">Em Operação</span>;
  }
  if (status === 'Manutenção') {
    return <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Manutenção</span>;
  }
  return <span className="text-xs font-medium text-red-700 whitespace-nowrap">Parada</span>;
}

export function ProducaoEquipeView({ machines, employees }: ProducaoEquipeViewProps) {
  const [statusFilter, setStatusFilter] = useState<'Todas' | MachineStatus>('Todas');
  const [search, setSearch] = useState('');

  const assignedEmployeeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of machines) {
      for (const slot of [...m.coladores, ...m.arremates]) {
        if (slot.operatorId) ids.add(slot.operatorId);
      }
    }
    return ids;
  }, [machines]);

  const activeEmployeesCount = employees.filter((e) => e.status === 'Ativo').length;
  const allocatedActiveCount = employees.filter(
    (e) => e.status === 'Ativo' && assignedEmployeeIds.has(e.id)
  ).length;
  const availableActiveCount = Math.max(0, activeEmployeesCount - allocatedActiveCount);

  const operatingCount = machines.filter((m) => m.status === 'Em Operação').length;
  const maintenanceCount = machines.filter((m) => m.status === 'Manutenção').length;

  const filteredMachines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return machines.filter((m) => {
      const slots = [...m.coladores, ...m.arremates];
      const hasTeam = slots.some((slot) => Boolean(slot.operatorId));
      const isRelevant =
        statusFilter !== 'Todas' ||
        hasTeam ||
        m.status !== 'Parada' ||
        Number(m.producedQty || 0) > 0;
      if (!isRelevant) return false;
      if (statusFilter !== 'Todas' && m.status !== statusFilter) return false;

      if (q) {
        const teamNames = slots.map((slot) => slot.operatorName).filter(Boolean).join(' ');
        const haystack = `${m.code} ${m.name} ${m.sector} ${m.materialName || ''} ${teamNames}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [machines, statusFilter, search]);

  const totalFilteredQty = useMemo(
    () => filteredMachines.reduce((acc, m) => acc + Number(m.producedQty || 0), 0),
    [filteredMachines]
  );

  return (
    <div className="space-y-6">
      {/* Faixa de Resumo */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Máquinas em Operação</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-emerald-700 tabular-nums">
              {operatingCount} / {machines.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Em turno</span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Em Manutenção</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-amber-700 tabular-nums">
              {maintenanceCount}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Com ajuste de meta</span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Alocados em Máquina</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-blue-700 tabular-nums">
              {allocatedActiveCount}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {availableActiveCount} disponível(is)
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Produção das Equipes</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-blue-700 tabular-nums">
              {formatNumber(totalFilteredQty, 0)} un
            </div>
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {filteredMachines.length} máquina(s)
          </span>
        </div>
      </section>

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Produção por Equipe</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Acompanhe as equipes escaladas em cada máquina, produção do turno e metas ajustadas por manutenção
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {(['Todas', 'Em Operação', 'Manutenção', 'Parada'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === status ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar máquina, material ou operador..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela de Máquinas e Equipes */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Factory className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Equipes Escaladas nas Máquinas</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Coladores (Esquerda / Direita) e Arremates vinculados com cálculo automático de meta líquida
              </p>
            </div>
          </div>
          <div className="flex items-baseline gap-2 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
            <span>{filteredMachines.length} máquina(s)</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-blue-700">{formatNumber(totalFilteredQty, 0)} un no turno</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Máquina</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3">Coladores</th>
                <th className="px-4 py-3">Arremates</th>
                <th className="px-4 py-3">Material / Meta</th>
                <th className="px-6 py-3 text-right">Total da Máquina</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMachines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                    Nenhuma máquina encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredMachines.map((m) => {
                  const colNames = m.coladores.map((c) => c.operatorName).filter(Boolean);
                  const arrNames = m.arremates.map((a) => a.operatorName).filter(Boolean);
                  const maintInfo = computeMaintenanceGoalInfo(m);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900">{m.code}</span>
                          <span className="text-xs text-slate-600">{m.name}</span>
                        </div>
                        {m.reallocatedFrom && (
                          <div className="mt-0.5 text-[11px] text-amber-700">
                            Equipe remanejada da {m.reallocatedFrom.fromMachineCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <MachineBoardStatusText status={m.status} />
                        {m.status === 'Manutenção' && !m.reallocatedTo && (
                          <div className="mt-0.5 text-[11px] text-amber-700">
                            Aguardando{maintInfo.waitMinutes > 0 ? ` · ${formatWaitDuration(maintInfo.waitMinutes)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {colNames.length > 0 ? colNames.join(' · ') : <span className="text-slate-400">Sem colador</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {arrNames.length > 0 ? arrNames.join(' · ') : <span className="text-slate-400">Sem arremate</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        <div>{m.materialName || 'Material Padrão'}</div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          Meta {formatNumber(maintInfo.effectiveGoal, 0)}
                          {maintInfo.deduction > 0 && (
                            <span className="ml-1.5 text-amber-700">
                              (base {formatNumber(maintInfo.baseGoal, 0)} · -{formatNumber(maintInfo.deduction, 0)})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-sm font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatNumber(m.producedQty, 0)} un
                      </td>
                    </tr>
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
