import React, { useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { MachineUnit, Product, UserActionPermissions } from '../../types';
import { formatNumber, parseLocaleNumber, sanitizeDecimalInput } from '../../utils/format';
import { Modal } from '../Modal';

interface ProdutosViewProps {
  products: Product[];
  machines: MachineUnit[];
  permissions?: UserActionPermissions;
  onSaveProduct: (payload: Partial<Product>, editId?: string) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
}

const UNIT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'un', label: 'Unidades (un)' },
  { value: 'aventais', label: 'Aventais (aventais)' },
  { value: 'm', label: 'Metros (m)' },
  { value: 'kg', label: 'Quilos (kg)' },
  { value: 'pares', label: 'Pares (pares)' },
];

export function ProdutosView({
  products,
  machines,
  permissions,
  onSaveProduct,
  onDeleteProduct,
}: ProdutosViewProps) {
  const canManageCatalogs = permissions?.canManageCatalogs ?? true;
  const canDeleteRecords = permissions?.canDeleteRecords ?? true;
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const [name, setName] = useState('');
  const [dailyGoal, setDailyGoal] = useState('3300');
  const [unit, setUnit] = useState('un');
  const [notes, setNotes] = useState('');

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.unit.toLowerCase().includes(q) ||
      (p.notes || '').toLowerCase().includes(q)
    );
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDailyGoal('3300');
    setUnit('un');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setDailyGoal(String(p.dailyGoal && p.dailyGoal > 0 ? p.dailyGoal : 3300));
    setUnit(p.unit || 'un');
    setNotes(p.notes || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Informe o nome do produto.');
      return;
    }
    const parsedGoal = parseLocaleNumber(dailyGoal);
    if (!parsedGoal || parsedGoal <= 0) {
      setFormError('Informe uma meta diária padrão maior que zero.');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      await onSaveProduct(
        {
          name: trimmedName,
          dailyGoal: Math.round(parsedGoal),
          unit: unit.trim() || 'un',
          notes: notes.trim(),
        },
        editing?.id
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct || deletingBusy) return;
    setDeletingBusy(true);
    try {
      await onDeleteProduct(deletingProduct.id);
      setDeletingProduct(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Cadastro de Produtos</h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {products.length} produto(s) cadastrado(s) · Nome, meta diária padrão, unidade e vínculo com máquinas
          </p>
        </div>
        {canManageCatalogs && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Cadastrar Produto
          </button>
        )}
      </div>

      {/* Busca Rápida */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, código ou observação..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
          Exibindo {filtered.length} de {products.length}
        </span>
      </div>

      {/* Tabela de Produtos */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3 whitespace-nowrap">Código</th>
                <th className="px-4 py-3 whitespace-nowrap">Produto</th>
                <th className="px-4 py-3 whitespace-nowrap">Unidade</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Meta Diária Padrão</th>
                <th className="px-4 py-3 whitespace-nowrap">Observação</th>
                <th className="px-4 py-3 whitespace-nowrap">Máquinas Vinculadas</th>
                <th className="px-6 py-3 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-500">
                    {products.length === 0
                      ? 'Nenhum produto cadastrado ainda. Clique em Cadastrar Produto para começar.'
                      : 'Nenhum produto encontrado com a busca informada.'}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const linkedMachines = machines.filter((m) => m.productId === p.id);
                  const goalValue = p.dailyGoal && p.dailyGoal > 0 ? p.dailyGoal : 3300;
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
                        {p.code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">{p.name}</td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">{p.unit}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatNumber(goalValue, 0)} {p.unit}/dia
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {p.notes ? p.notes : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                        {linkedMachines.length > 0 ? (
                          <span className="font-mono text-slate-800">
                            {linkedMachines.length} · {linkedMachines.map((m) => m.code).join(', ')}
                          </span>
                        ) : (
                          <span className="text-slate-400">Nenhuma</span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        {canManageCatalogs || canDeleteRecords ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            {canManageCatalogs && (
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                className="rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                                aria-label={`Editar ${p.name}`}
                                title="Editar produto"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {canDeleteRecords && (
                              <button
                                type="button"
                                onClick={() => setDeletingProduct(p)}
                                className="rounded p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                                aria-label={`Excluir ${p.name}`}
                                title="Excluir produto"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Somente leitura</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Cadastro / Edição */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editing ? `Editar Produto · ${editing.name}` : 'Cadastrar Novo Produto'}
        subtitle="Informe o nome, a meta diária padrão, a unidade e uma observação opcional"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</div>
          )}

          <div>
            <label htmlFor="product-name-input" className="mb-1 block text-xs font-medium text-slate-700">
              Nome do Produto *
            </label>
            <input
              id="product-name-input"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              placeholder="Ex: Avental Cirúrgico SMS ou Compressa 13 Fios"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="product-goal-input" className="mb-1 block text-xs font-medium text-slate-700">
                Meta Diária Padrão *
              </label>
              <input
                id="product-goal-input"
                required
                type="text"
                inputMode="numeric"
                value={dailyGoal}
                onChange={(e) => setDailyGoal(sanitizeDecimalInput(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                placeholder="Ex: 3300 ou 2200"
              />
            </div>

            <div>
              <label htmlFor="product-unit-select" className="mb-1 block text-xs font-medium text-slate-700">
                Unidade *
              </label>
              <select
                id="product-unit-select"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                {!UNIT_OPTIONS.some((opt) => opt.value === unit) && (
                  <option value={unit}>{unit}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="product-notes-input" className="mb-1 block text-xs font-medium text-slate-700">
              Observação
            </label>
            <textarea
              id="product-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              placeholder="Ex: Gramatura, medida, cor ou especificação de acabamento"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Cadastrar Produto'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmação de Exclusão */}
      <Modal
        open={Boolean(deletingProduct)}
        onClose={() => {
          if (!deletingBusy) setDeletingProduct(null);
        }}
        title={deletingProduct ? `Excluir ${deletingProduct.name}?` : 'Excluir Produto'}
        subtitle="O produto será removido do catálogo de seleção"
        maxWidth="max-w-md"
      >
        {deletingProduct && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Deseja remover <strong className="font-semibold text-slate-900">{deletingProduct.name}</strong> (
              <span className="font-mono text-xs">{deletingProduct.code}</span>) do catálogo?
            </p>
            <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Os apontamentos e fechamentos já registrados serão preservados no histórico e nos relatórios.
            </p>
            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingProduct(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={handleConfirmDelete}
                className="rounded-md bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {deletingBusy ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
