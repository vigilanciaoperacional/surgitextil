import React, { useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import type { WasteRecord } from '../../types';
import { formatDate, formatNumber, parseLocaleNumber, sanitizeDecimalInput } from '../../utils/format';
import { Modal } from '../Modal';

interface PerdasViewProps {
  wasteRecords: WasteRecord[];
  onCreateWaste: (payload: Partial<WasteRecord>) => Promise<void>;
  onDeleteWaste: (id: string) => Promise<void>;
}

const MESA_SUGGESTIONS = Array.from({ length: 20 }, (_, i) => `Mesa ${String(i + 1).padStart(2, '0')}`);

export function PerdasView({ wasteRecords, onCreateWaste, onDeleteWaste }: PerdasViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [tableNumber, setTableNumber] = useState('Mesa 01');
  const [quantity, setQuantity] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = wasteRecords.filter((w) => {
    const q = search.trim().toLowerCase();
    return !q || (w.tableNumber || '').toLowerCase().includes(q);
  });

  const totalQty = wasteRecords.reduce((acc, w) => acc + w.quantity, 0);

  const handleOpen = () => {
    setTableNumber('Mesa 01');
    setQuantity('');
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericQty = parseLocaleNumber(quantity);
    if (!tableNumber.trim()) {
      setErrorMsg('Informe o número da mesa.');
      return;
    }
    if (!numericQty || numericQty <= 0) {
      setErrorMsg('Informe uma quantidade de perda maior que zero.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      await onCreateWaste({
        tableNumber: tableNumber.trim(),
        quantity: numericQty,
        date: new Date().toISOString().slice(0, 10),
      });
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao registrar perda.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId === id) return;
    setDeletingId(id);
    try {
      await onDeleteWaste(id);
    } finally {
      setDeletingId((curr) => (curr === id ? null : curr));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Perdas e Desperdícios</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Registro simples por número da mesa e quantidade de perda
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Registrar Perda
        </button>
      </div>

      {/* Resumo */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200/90 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Registros de Perda</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {wasteRecords.length} registro(s)
          </div>
          <p className="mt-1 text-xs text-slate-500">Total de lançamentos por mesa</p>
        </div>
        <div className="rounded-lg border border-slate-200/90 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Quantidade Total de Perda</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {formatNumber(totalQty, 2)}
          </div>
          <p className="mt-1 text-xs text-slate-500">Soma das perdas registradas</p>
        </div>
      </section>

      {/* Busca */}
      <div className="rounded-lg border border-slate-200/90 bg-white p-4">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar número da mesa..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela: Número da Mesa e Quantidade de Perda */}
      <div className="overflow-hidden rounded-lg border border-slate-200/90 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-6 py-3.5">Data</th>
                <th className="px-4 py-3.5">Número da Mesa</th>
                <th className="px-4 py-3.5 text-right">Quantidade de Perda</th>
                <th className="px-6 py-3.5 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-slate-500">
                    Nenhuma perda registrada para a busca informada.
                  </td>
                </tr>
              ) : (
                filtered.map((w) => (
                  <tr key={w.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDate(w.date)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-900">{w.tableNumber || '—'}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-red-700 tabular-nums whitespace-nowrap">
                      {formatNumber(w.quantity)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={deletingId === w.id}
                        onClick={() => handleDelete(w.id)}
                        className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                        aria-label={`Excluir perda da ${w.tableNumber}`}
                        title={`Excluir perda da ${w.tableNumber}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: somente Número da Mesa e Quantidade de Perda */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar Perda"
        subtitle="Informe o número da mesa e a quantidade de perda"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{errorMsg}</div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Número da Mesa</label>
              <input
                required
                list="mesas-list"
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                placeholder="Ex: Mesa 01 ou 05"
              />
              <datalist id="mesas-list">
                {MESA_SUGGESTIONS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Quantidade de Perda</label>
              <input
                required
                autoFocus
                type="text"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(sanitizeDecimalInput(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                placeholder="Ex: 12,5"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? 'Registrando...' : 'Registrar Perda'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
