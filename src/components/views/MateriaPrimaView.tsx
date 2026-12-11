import React, { useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import type { RawMaterial } from '../../types';
import { formatDate } from '../../utils/format';
import { Modal } from '../Modal';

interface MateriaPrimaViewProps {
  materials: RawMaterial[];
  onCreateMaterial: (payload: Partial<RawMaterial>) => Promise<void>;
  onDeleteMaterial: (id: string) => Promise<void>;
}

export function MateriaPrimaView({ materials, onCreateMaterial, onDeleteMaterial }: MateriaPrimaViewProps) {
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = materials.filter((m) => {
    const q = search.trim().toLowerCase();
    return !q || m.name.toLowerCase().includes(q);
  });

  const openCreate = () => {
    setName('');
    setErrorMsg('');
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Informe o nome do produto.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      await onCreateMaterial({ name: name.trim() });
      setCreateOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar matéria-prima.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId === id) return;
    setDeletingId(id);
    try {
      await onDeleteMaterial(id);
    } finally {
      setDeletingId((curr) => (curr === id ? null : curr));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Matéria-Prima</h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {materials.length} produto(s) cadastrado(s)
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Cadastrar Produto
        </button>
      </div>

      {/* Busca */}
      <div className="rounded-lg border border-slate-200/90 bg-white p-4">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nome do produto..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Tabela simples: apenas Nome do Produto */}
      <div className="overflow-hidden rounded-lg border border-slate-200/90 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-6 py-3.5">Nome do Produto</th>
                <th className="px-4 py-3.5">Data</th>
                <th className="px-6 py-3.5 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-6 py-10 text-center text-sm text-slate-500">
                    {materials.length === 0
                      ? 'Nenhum produto cadastrado na matéria-prima.'
                      : 'Nenhum produto encontrado para a busca informada.'}
                  </td>
                </tr>
              ) : (
                filtered.map((mat) => (
                  <tr key={mat.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{mat.name}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(mat.updatedAt)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={deletingId === mat.id}
                        onClick={() => handleDelete(mat.id)}
                        className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                        aria-label={`Excluir ${mat.name}`}
                        title={`Excluir ${mat.name}`}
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

      {/* Modal: somente Nome do Produto */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Cadastrar Matéria-Prima"
        subtitle="Informe o nome do produto"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{errorMsg}</div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Nome do Produto</label>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              placeholder="Ex: Fio Algodão Penteado 30/1"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
