import React, { useMemo, useState } from 'react';
import { ClipboardList, Download, RefreshCw, Search } from 'lucide-react';
import type { AuditLogEntry, AuditModule } from '../../types';
import { getRoleLabel } from '../../utils/authPresets';
import { exportToCsv, formatDateTime } from '../../utils/format';

interface AuditoriaViewProps {
  auditLogs: AuditLogEntry[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
}

const AUDIT_MODULES: AuditModule[] = [
  'Controle de Produção',
  'Produtos',
  'Funcionários',
  'Advertências',
  'Ordens de Serviço',
  'Usuários',
  'Matéria-Prima',
  'Perdas',
  'Acesso',
];

function getActionTone(action: string, module: AuditModule): string {
  const lower = action.toLowerCase();
  if (lower.includes('exclus') || lower.includes('remov') || module === 'Advertências') {
    return 'text-red-700';
  }
  if (lower.includes('manuten') || lower.includes('zer') || lower.includes('perda')) {
    return 'text-amber-700';
  }
  if (lower.includes('edi') || lower.includes('atualiz') || lower.includes('config')) {
    return 'text-blue-700';
  }
  return 'text-slate-900';
}

export function AuditoriaView({ auditLogs, loading, error, onRefresh }: AuditoriaViewProps) {
  const [actorFilter, setActorFilter] = useState<string>('Todos');
  const [moduleFilter, setModuleFilter] = useState<'Todos' | AuditModule>('Todos');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  const actorOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const entry of auditLogs) {
      const key = entry.actorUsername || entry.actorId;
      if (!key || map.has(key)) continue;
      map.set(key, {
        id: key,
        label: `${entry.actorName} (${entry.actorUsername})`,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      const actorKey = entry.actorUsername || entry.actorId;
      if (actorFilter !== 'Todos' && actorKey !== actorFilter) {
        return false;
      }
      if (moduleFilter !== 'Todos' && entry.module !== moduleFilter) {
        return false;
      }
      const entryDate = entry.timestamp.slice(0, 10);
      if (startDate && entryDate < startDate) {
        return false;
      }
      if (endDate && entryDate > endDate) {
        return false;
      }
      if (q) {
        const changesText = (entry.changes || [])
          .map((c) => `${c.field} ${c.before || ''} ${c.after || ''}`)
          .join(' ');
        const haystack =
          `${entry.actorName} ${entry.actorUsername} ${entry.module} ${entry.action} ${entry.targetLabel} ${entry.summary} ${changesText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, actorFilter, moduleFilter, startDate, endDate, search]);

  const handleExportCsv = () => {
    exportToCsv(
      `surgitextil_auditoria_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Data / Hora', 'Usuário', 'Login', 'Perfil', 'Módulo', 'Ação', 'Registro Afetado', 'Resumo', 'Alterações'],
      filteredLogs.map((entry) => [
        formatDateTime(entry.timestamp),
        entry.actorName,
        entry.actorUsername,
        getRoleLabel(entry.actorRole),
        entry.module,
        entry.action,
        entry.targetLabel,
        entry.summary,
        (entry.changes || [])
          .map((c) => {
            if (c.before !== undefined && c.after !== undefined) {
              return `${c.field}: ${c.before} -> ${c.after}`;
            }
            if (c.after !== undefined) return `${c.field}: ${c.after}`;
            return `${c.field}: ${c.before ?? ''}`;
          })
          .join(' | '),
      ])
    );
  };

  const hasActiveFilters =
    actorFilter !== 'Todos' || moduleFilter !== 'Todos' || Boolean(startDate) || Boolean(endDate) || Boolean(search.trim());

  const clearFilters = () => {
    setActorFilter('Todos');
    setModuleFilter('Todos');
    setStartDate('');
    setEndDate('');
    setSearch('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <ClipboardList className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Auditoria do Sistema</h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Rastreamento de quem fez cada alteração, em qual registro e o que foi modificado ({filteredLogs.length}{' '}
              {filteredLogs.length === 1 ? 'registro' : 'registros'})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar Auditoria CSV
          </button>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <label htmlFor="audit-actor" className="mb-1 block text-[11px] font-medium text-slate-500">
            Usuário
          </label>
          <select
            id="audit-actor"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="Todos">Todos os usuários</option>
            {actorOptions.map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="audit-module" className="mb-1 block text-[11px] font-medium text-slate-500">
            Área / Módulo
          </label>
          <select
            id="audit-module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as 'Todos' | AuditModule)}
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="Todos">Todos os módulos</option>
            {AUDIT_MODULES.map((mod) => (
              <option key={mod} value={mod}>
                {mod}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="audit-start" className="mb-1 block text-[11px] font-medium text-slate-500">
            Data Inicial
          </label>
          <input
            id="audit-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="audit-end" className="mb-1 block text-[11px] font-medium text-slate-500">
            Data Final
          </label>
          <input
            id="audit-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-2">
          <label htmlFor="audit-search" className="mb-1 block text-[11px] font-medium text-slate-500">
            Busca rápida
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="audit-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar alteração..."
              className="w-full rounded-md border border-slate-200 bg-white py-2 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="sm:col-span-2 lg:col-span-12 flex justify-end border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* Tabela de Auditoria */}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-white p-6 text-center">
          <p className="text-sm font-medium text-red-700">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-3 rounded-md bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
          >
            Tentar novamente
          </button>
        </div>
      ) : loading && auditLogs.length === 0 ? (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-6">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-10 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Quem Alterou</th>
                  <th className="px-4 py-3">Área / Ação</th>
                  <th className="px-4 py-3">Registro Afetado</th>
                  <th className="px-6 py-3">O que foi alterado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-500">
                      Nenhum evento de auditoria encontrado para os filtros informados.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((entry) => (
                    <tr key={entry.id} className="align-top transition-colors hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateTime(entry.timestamp)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-900">{entry.actorName}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          <span className="font-mono">{entry.actorUsername}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{getRoleLabel(entry.actorRole)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className={`text-xs font-semibold ${getActionTone(entry.action, entry.module)}`}>
                          {entry.action}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{entry.module}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs font-medium text-slate-900">{entry.targetLabel}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{entry.targetType}</div>
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="text-xs text-slate-800">{entry.summary}</div>
                        {entry.changes && entry.changes.length > 0 && (
                          <div className="mt-1.5 space-y-0.5 border-l-2 border-slate-200 pl-2.5 text-[11px] text-slate-600">
                            {entry.changes.map((chg, idx) => (
                              <div key={`${entry.id}-chg-${idx}`}>
                                <span className="font-medium text-slate-700">{chg.field}:</span>{' '}
                                {chg.before !== undefined && chg.after !== undefined ? (
                                  <>
                                    <span className="text-slate-400 line-through">{chg.before}</span>{' '}
                                    <span aria-hidden="true">→</span>{' '}
                                    <span className="font-medium text-slate-900">{chg.after}</span>
                                  </>
                                ) : chg.after !== undefined ? (
                                  <span className="font-medium text-slate-900">{chg.after}</span>
                                ) : (
                                  <span className="text-slate-500">{chg.before}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
