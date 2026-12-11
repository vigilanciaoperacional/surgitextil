import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { HistoryEntry, HistoryType } from '../../types';
import { exportToCsv, formatDateTime, formatNumber } from '../../utils/format';

interface HistoricoViewProps {
  history: HistoryEntry[];
}

const TYPES: ('Todas' | HistoryType)[] = [
  'Todas',
  'Fechamento do Dia',
  'Ordem de Produção',
  'Apontamento',
  'Entrada Matéria-Prima',
  'Saída Matéria-Prima',
  'Máquina / Estação',
  'Perda / Desperdício',
  'Cadastro',
];

export function HistoricoView({ history }: HistoricoViewProps) {
  const [typeFilter, setTypeFilter] = useState<'Todas' | HistoryType>('Todas');
  const [search, setSearch] = useState('');

  const filtered = history.filter((item) => {
    const matchType = typeFilter === 'Todas' || item.type === typeFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      item.description.toLowerCase().includes(q) ||
      item.reference.toLowerCase().includes(q) ||
      item.responsible.toLowerCase().includes(q) ||
      item.type.toLowerCase().includes(q);
    return matchType && matchQ;
  });

  const handleExport = () => {
    exportToCsv(
      `sugirtextil_historico_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Data/Hora', 'Tipo', 'Referência', 'Descrição', 'Quantidade', 'Unidade', 'Responsável'],
      filtered.map((h) => [
        formatDateTime(h.timestamp),
        h.type,
        h.reference,
        h.description,
        h.quantityDelta ?? '',
        h.unit ?? '',
        h.responsible,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Histórico de Movimentações</h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Registro completo e auditável de todas as operações ({history.length} eventos)
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar Histórico CSV
        </button>
      </div>

      {/* Filtros */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex items-center gap-2">
          <label htmlFor="history-type" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Tipo de Evento:
          </label>
          <select
            id="history-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'Todas' | HistoryType)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Consultar OP, código, material ou responsável..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Data / Hora</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Referência</th>
                <th className="px-4 py-3">Descrição da Movimentação</th>
                <th className="px-4 py-3 text-right">Variação</th>
                <th className="px-6 py-3">Responsável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                    Nenhuma movimentação encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.timestamp)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-800 whitespace-nowrap">{item.type}</td>
                    <td className="px-4 py-3.5 font-mono text-xs font-medium text-blue-700 whitespace-nowrap">
                      {item.reference}
                    </td>
                    <td className="px-4 py-3.5 text-slate-800">{item.description}</td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {item.quantityDelta !== undefined ? (
                        <span className={item.quantityDelta >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                          {item.quantityDelta >= 0 ? '+' : ''}
                          {formatNumber(item.quantityDelta)} {item.unit || ''}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">{item.responsible}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
