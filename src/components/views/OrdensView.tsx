import { useState } from 'react';
import { CheckCircle2, Download, Play, Search, Trash2 } from 'lucide-react';
import type { OrderPriority, OrderStatus, ProductionOrder } from '../../types';
import { exportToCsv, formatDate, formatNumber } from '../../utils/format';
import { OrderStatusText, PriorityText } from '../StatusLabel';

interface OrdensViewProps {
  orders: ProductionOrder[];
  onDeleteOrder: (id: string) => Promise<void>;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onOpenProduce: (orderId: string) => void;
  onOpenNewOrder: () => void;
}

export function OrdensView({
  orders,
  onDeleteOrder,
  onUpdateStatus,
  onOpenProduce,
  onOpenNewOrder,
}: OrdensViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | OrderStatus>('Todas');
  const [priorityFilter, setPriorityFilter] = useState<'Todas' | OrderPriority>('Todas');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (deletingId === id) return;
    setDeletingId(id);
    try {
      await onDeleteOrder(id);
    } finally {
      setDeletingId((curr) => (curr === id ? null : curr));
    }
  };

  const todayYmd = new Date().toISOString().slice(0, 10);

  const filtered = orders.filter((o) => {
    const matchStatus = statusFilter === 'Todas' || o.status === statusFilter;
    const matchPrio = priorityFilter === 'Todas' || o.priority === priorityFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      o.opNumber.toLowerCase().includes(q) ||
      o.productName.toLowerCase().includes(q) ||
      o.productCode.toLowerCase().includes(q);
    return matchStatus && matchPrio && matchQ;
  });

  const inProgressOrders = orders.filter((o) => o.status === 'Em Produção');
  const pendingOrders = orders.filter((o) => o.status === 'Pendente');
  const completedOrders = orders.filter((o) => o.status === 'Concluído');

  const totalPlanned = orders.reduce((acc, o) => acc + o.plannedQty, 0);
  const totalProduced = orders.reduce((acc, o) => acc + o.producedQty, 0);
  const totalPending = orders
    .filter((o) => o.status !== 'Concluído')
    .reduce((acc, o) => acc + Math.max(0, o.plannedQty - o.producedQty), 0);
  const overallPct = totalPlanned > 0 ? Math.min(100, Math.round((totalProduced / totalPlanned) * 100)) : 0;

  const handleExport = () => {
    exportToCsv(
      `surgitextil_ordens_${todayYmd}.csv`,
      ['OP', 'Código', 'Produto', 'Planejado', 'Produzido', 'Pendente', 'Unidade', 'Status', 'Prioridade', 'Entrega'],
      filtered.map((o) => [
        o.opNumber,
        o.productCode,
        o.productName,
        o.plannedQty,
        o.producedQty,
        Math.max(0, o.plannedQty - o.producedQty),
        o.unit,
        o.status,
        o.priority,
        formatDate(o.dueDate),
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Ordens de Produção</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Planejamento de lotes, prioridades, acompanhamento de execução e prazos de entrega
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV
        </button>
      </div>

      {/* Resumo Executivo */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200/90 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total de Ordens</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">{orders.length}</span>
            <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">{overallPct}% concluído</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Planejado: {formatNumber(totalPlanned, 0)} un/m
          </p>
        </div>

        <div className="rounded-lg border border-slate-200/90 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Em Produção</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-blue-700 tabular-nums">
              {inProgressOrders.length}
            </span>
            <span className="text-xs text-slate-500">ordens ativas</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Produzido: {formatNumber(totalProduced, 0)} un/m
          </p>
        </div>

        <div className="rounded-lg border border-slate-200/90 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Saldo Pendente</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {formatNumber(totalPending, 0)}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">{pendingOrders.length} aguardando</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">Volume restante para entrega</p>
        </div>

        <div className="rounded-lg border border-slate-200/90 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Ordens Concluídas</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {completedOrders.length}
            </span>
            <span className="text-xs text-slate-500">entregues</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">Lotes finalizados 100%</p>
        </div>
      </section>

      {/* Filtros e Busca */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200/90 bg-white p-4 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['Todas', 'Pendente', 'Em Produção', 'Concluído'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
            {(['Todas', 'Urgente', 'Alta', 'Normal'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  priorityFilter === p ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p === 'Todas' ? 'Prioridade: Todas' : p}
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
            placeholder="Buscar OP, código ou produto..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-hidden rounded-lg border border-slate-200/90 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-6 py-3.5">Nº Ordem</th>
                <th className="px-4 py-3.5">Produto a Produzir</th>
                <th className="px-4 py-3.5 text-right">Planejado</th>
                <th className="px-4 py-3.5 text-right">Produzido</th>
                <th className="px-4 py-3.5 text-right">Pendente</th>
                <th className="px-4 py-3.5">Progresso</th>
                <th className="px-4 py-3.5">Prioridade</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Entrega</th>
                <th className="px-6 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center">
                    <p className="text-sm text-slate-500">
                      {orders.length === 0
                        ? 'Nenhuma ordem de produção cadastrada ainda.'
                        : 'Nenhuma ordem de produção encontrada para os filtros aplicados.'}
                    </p>
                    {orders.length === 0 ? (
                      <button
                        type="button"
                        onClick={onOpenNewOrder}
                        className="mt-3 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                      >
                        Abrir Primeira Ordem
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setStatusFilter('Todas');
                          setPriorityFilter('Todas');
                        }}
                        className="mt-3 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Limpar filtros
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((o) => {
                  const pending = Math.max(0, o.plannedQty - o.producedQty);
                  const pct = o.plannedQty > 0 ? Math.min(100, Math.round((o.producedQty / o.plannedQty) * 100)) : 0;
                  return (
                    <tr key={o.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-900">{o.opNumber}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          Início {formatDate(o.startDate)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">{o.productName}</div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500">{o.productCode}</div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {formatNumber(o.plannedQty, 0)} {o.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatNumber(o.producedQty, 0)} {o.unit}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-medium text-amber-700 tabular-nums whitespace-nowrap">
                        {formatNumber(pending, 0)} {o.unit}
                      </td>
                      <td className="w-32 px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                o.status === 'Concluído' ? 'bg-emerald-600' : 'bg-blue-700'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-slate-600 tabular-nums">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <PriorityText priority={o.priority} />
                      </td>
                      <td className="px-4 py-3.5">
                        <OrderStatusText status={o.status} />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(o.dueDate)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {o.status === 'Pendente' && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(o.id, 'Em Produção')}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                              title="Iniciar produção"
                            >
                              <Play className="h-3 w-3" />
                              Iniciar
                            </button>
                          )}
                          {o.status !== 'Concluído' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenProduce(o.id)}
                                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap"
                              >
                                Apontar
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(o.id, 'Concluído')}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
                                title="Marcar ordem como concluída"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Concluir
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={deletingId === o.id}
                            onClick={() => handleDelete(o.id)}
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                            aria-label={`Excluir ${o.opNumber}`}
                            title={`Excluir ${o.opNumber}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
