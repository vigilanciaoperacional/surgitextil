import { ArrowRight } from 'lucide-react';
import type { NavModule, SugirtextilDatabase } from '../../types';
import { formatDate, formatDateTime, formatNumber } from '../../utils/format';
import {
  computeColadorDuoWeeklyStats,
  computeMachineDailyGoals,
  computeMachineWeeklyStats,
  getLocalYmd,
} from '../../utils/productionAnalytics';
import { OrderStatusText, PriorityText } from '../StatusLabel';

interface PainelViewProps {
  db: SugirtextilDatabase;
  onNavigate: (module: NavModule) => void;
  onQuickProduce: (orderId: string) => void;
}

export function PainelView({ db, onNavigate, onQuickProduce }: PainelViewProps) {
  const totalPlanned = db.orders.reduce((acc, o) => acc + o.plannedQty, 0);
  const totalProduced = db.orders.reduce((acc, o) => acc + o.producedQty, 0);
  const progressPct = totalPlanned > 0 ? Math.min(100, Math.round((totalProduced / totalPlanned) * 100)) : 0;

  const activeOrders = db.orders.filter((o) => o.status !== 'Concluído');
  const pendingCount = db.orders.filter((o) => o.status === 'Pendente').length;
  const inProgressCount = db.orders.filter((o) => o.status === 'Em Produção').length;
  const completedCount = db.orders.filter((o) => o.status === 'Concluído').length;

  const runningMachines = db.machines.filter((m) => m.status === 'Em Operação').length;
  const totalMachinesProd = db.machines.reduce((acc, m) => acc + m.producedQty, 0);

  const totalWasteQty = db.wasteRecords.reduce((acc, w) => acc + w.quantity, 0);

  const weekStartYmd = getLocalYmd(-6);
  const weekEndYmd = getLocalYmd(0);
  const machineDailyGoals = computeMachineDailyGoals(db.productionLogs, db.machines, weekEndYmd);
  const achievedGoalsCount = machineDailyGoals.filter((g) => g.achieved).length;
  const machinesWithTodayProd = machineDailyGoals.filter((g) => g.produced > 0);
  const painelGoalRows =
    machinesWithTodayProd.length > 0
      ? [...machinesWithTodayProd].sort((a, b) => b.pct - a.pct || b.produced - a.produced)
      : machineDailyGoals.slice(0, 6);
  const weeklyMachineStats = computeMachineWeeklyStats(db.productionLogs, db.machines, weekStartYmd, weekEndYmd);
  const weeklyDuoStats = computeColadorDuoWeeklyStats(db.productionLogs, db, weekStartYmd, weekEndYmd);

  const dailySeries = Array.from({ length: 7 }, (_, i) => {
    const ymd = getLocalYmd(-(6 - i));
    const [, mm, dd] = ymd.split('-');
    const label = `${dd}/${mm}`;
    const total = db.productionLogs
      .filter((log) => log.date.slice(0, 10) === ymd)
      .reduce((acc, log) => acc + log.quantity, 0);
    return { ymd, label, total };
  });
  const maxDaily = Math.max(1, ...dailySeries.map((d) => d.total));

  return (
    <div className="space-y-6">
      {/* 4 Indicadores Principais */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Produção Acumulada nas OPs</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(totalProduced, 0)}
            </span>
            <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">{progressPct}% da meta</span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-700 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="mt-2.5 text-xs text-slate-500 tabular-nums">
            Planejado total: {formatNumber(totalPlanned, 0)} un/m
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Máquinas (Colador Esq/Dir + Arremate 1/2)</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {runningMachines} / {db.machines.length}
            </span>
            <span className="font-mono text-xs text-emerald-700 tabular-nums">em operação</span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-600 tabular-nums">
            <span>Produzido nas 20 máquinas: {formatNumber(totalMachinesProd, 0)} un</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('controle')}
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            Abrir 20 máquinas no controle
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Status das Ordens de Produção</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {activeOrders.length} ativas
            </span>
            <span className="font-mono text-xs text-slate-500 tabular-nums">{completedCount} concluídas</span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span>{inProgressCount} em produção</span>
            <span aria-hidden="true">·</span>
            <span>{pendingCount} pendentes</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ordens')}
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            Gerenciar ordens de produção
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Perdas e Desperdícios</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatNumber(totalWasteQty, 1)}
            </span>
            <span className="font-mono text-xs text-red-700 tabular-nums">{db.wasteRecords.length} registros</span>
          </div>
          <p className="mt-3 text-xs text-slate-600 tabular-nums">
            Total de perdas lançadas por mesa
          </p>
          <button
            type="button"
            onClick={() => onNavigate('perdas')}
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            Ver detalhamento de perdas
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Metas Diárias por Máquina e Grupo (Hoje) */}
      {painelGoalRows.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Metas Diárias por Máquina e Grupo (Hoje)</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Meta individual de cada máquina e sua equipe (Coladores + Arremates), sem interferência entre máquinas ·{' '}
                <span className="font-mono font-medium text-slate-700 tabular-nums">
                  {achievedGoalsCount} / {db.machines.length} meta(s) batida(s)
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('controle')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Ver todas as 20 máquinas
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {painelGoalRows.map((goal) => (
              <div key={goal.machineId} className="space-y-1.5 border-t border-slate-100 pt-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-slate-900">{goal.machineName}</span>
                    <span className="ml-1.5 font-mono text-xs text-slate-400">{goal.machineCode}</span>
                    <span className="ml-2 text-xs text-slate-500">{goal.materialName}</span>
                  </div>
                  <div className="shrink-0 font-mono text-xs tabular-nums whitespace-nowrap">
                    <span className={`font-semibold ${goal.achieved ? 'text-emerald-700' : 'text-blue-700'}`}>
                      {formatNumber(goal.produced, 0)}
                    </span>
                    <span className="text-slate-400">
                      {' '}
                      / {formatNumber(goal.dailyGoal, 0)} {goal.unitLabel}
                    </span>
                    <span className={`ml-2 font-semibold ${goal.achieved ? 'text-emerald-700' : 'text-slate-800'}`}>
                      {goal.pct}%
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      goal.achieved ? 'bg-emerald-600' : 'bg-blue-700'
                    }`}
                    style={{ width: `${goal.barPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 tabular-nums">
                  <span className="truncate">
                    Colagem: {goal.coladoresLabel || '—'} · Arremate: {goal.arrematesLabel || '—'}
                  </span>
                  <span className="shrink-0 whitespace-nowrap">
                    {goal.achieved
                      ? 'Meta batida'
                      : `Faltam ${formatNumber(goal.remaining, 0)} ${goal.unitLabel}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Produção dos últimos 7 dias + Alertas de Matéria-Prima */}
      <section className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Produção Apontada nos Últimos 7 Dias</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Volume diário consolidado a partir dos apontamentos de produção e máquinas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Relatório completo
            </button>
          </div>

          <div className="mt-6 grid grid-cols-7 items-end gap-3 pt-4" style={{ minHeight: 190 }}>
            {dailySeries.map((day) => {
              const barPct = day.total > 0 ? Math.max(10, Math.round((day.total / maxDaily) * 100)) : 4;
              return (
                <div key={day.ymd} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className="font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                    {day.total > 0 ? formatNumber(day.total, 0) : '0'}
                  </span>
                  <div className="flex h-32 w-full items-end rounded-md bg-slate-100/80 p-1">
                    <div
                      className={`w-full rounded-sm transition-all duration-300 ${
                        day.total > 0 ? 'bg-blue-700' : 'bg-slate-200'
                      }`}
                      style={{ height: `${barPct}%` }}
                      title={`${day.label}: ${formatNumber(day.total)} produzidos`}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Matérias-Primas Cadastradas</h3>
              <p className="mt-0.5 text-xs text-slate-500">Produtos registrados na aba Matéria-Prima</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('materias-primas')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Ver matérias-primas
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {db.rawMaterials.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Nenhum produto cadastrado em matéria-prima.
              </div>
            ) : (
              db.rawMaterials.slice(0, 6).map((mat) => (
                <div key={mat.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0 truncate text-sm font-medium text-slate-900">{mat.name}</div>
                  <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                    {formatDate(mat.updatedAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Ranking Semanal: Top 3 Máquinas e Top 3 Duplas de Coladores (Últimos 7 dias) */}
      <section className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">
        <div className="flex flex-col rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Top 3 Máquinas na Semana</h3>
              <p className="mt-0.5 text-xs text-slate-500">Máquinas que mais produziram nos últimos 7 dias</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Ver todas
            </button>
          </div>
          {weeklyMachineStats.top3.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-6 py-8 text-center text-sm text-slate-500">
              Sem apontamentos nas máquinas nos últimos 7 dias.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {weeklyMachineStats.top3.map((m, idx) => (
                <div key={m.id} className="flex items-center justify-between gap-4 px-6 py-3.5">
                  <div className="flex min-w-0 items-baseline gap-3">
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        idx === 0 ? 'text-amber-600' : idx === 1 ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {idx + 1}º
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">{m.name}</span>
                        <span className="font-mono text-xs text-slate-400">{m.code}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {m.materialName} · {m.logsCount} apont.
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                    {formatNumber(m.produced, 0)} un
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Top 3 Duplas de Coladores na Semana</h3>
              <p className="mt-0.5 text-xs text-slate-500">Duplas que mais produziram nos últimos 7 dias</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Ver ranking semanal
            </button>
          </div>
          {weeklyDuoStats.top3.length === 0 ? (
            <div className="flex flex-1 items-center justify-center px-6 py-8 text-center text-sm text-slate-500">
              Sem produção registrada para duplas de coladores nos últimos 7 dias.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {weeklyDuoStats.top3.map((duo, idx) => (
                <div key={duo.key} className="flex items-center justify-between gap-4 px-6 py-3.5">
                  <div className="flex min-w-0 items-baseline gap-3">
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        idx === 0 ? 'text-amber-600' : idx === 1 ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {idx + 1}º
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">{duo.label}</div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {duo.logsCount} apont.
                        {duo.machinesUsed.length > 0 && ` · Máq: ${duo.machinesUsed.join(', ')}`}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatNumber(duo.produced, 0)} un
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Ordens em Aberto + Últimas Movimentações */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white xl:col-span-8">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Ordens em Produção e Pendentes</h3>
              <p className="mt-0.5 text-xs text-slate-500">Acompanhamento direto com apontamento rápido</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ordens')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Ver todas as ordens
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Ordem / Artigo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Progresso</th>
                  <th className="px-4 py-3">Prazo</th>
                  <th className="px-6 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                      Nenhuma ordem em aberto no momento.
                    </td>
                  </tr>
                ) : (
                  activeOrders.map((order) => {
                    const pct = Math.min(100, Math.round((order.producedQty / order.plannedQty) * 100));
                    return (
                      <tr key={order.id} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-medium text-slate-900">{order.productName}</div>
                          <div className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
                            <span>{order.opNumber}</span>
                            <span aria-hidden="true">·</span>
                            <span>{order.productCode}</span>
                            <span aria-hidden="true">·</span>
                            <PriorityText priority={order.priority} />
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <OrderStatusText status={order.status} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                            {formatNumber(order.producedQty, 0)} / {formatNumber(order.plannedQty, 0)} {order.unit}
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-blue-700" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">{pct}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDate(order.dueDate)}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onQuickProduce(order.id)}
                            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            Apontar
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white xl:col-span-4">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Histórico Recente</h3>
              <p className="mt-0.5 text-xs text-slate-500">Últimas movimentações registradas</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('historico')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Ver tudo
            </button>
          </div>
          <div className="divide-y divide-slate-100 px-6">
            {db.history.slice(0, 6).map((item) => (
              <div key={item.id} className="py-3.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{item.type}</span>
                  <span className="font-mono tabular-nums">{formatDateTime(item.timestamp)}</span>
                </div>
                <p className="mt-1 text-sm leading-snug text-slate-800">{item.description}</p>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono">{item.reference}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.responsible}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
