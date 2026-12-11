import React, { useEffect, useState } from 'react';
import type { Employee, ProductionOrder } from '../types';
import { formatNumber, parseLocaleNumber, sanitizeDecimalInput } from '../utils/format';
import { Modal } from './Modal';

interface ProduceModalProps {
  order: ProductionOrder | null;
  employees: Employee[];
  onClose: () => void;
  onSubmit: (
    orderId: string,
    payload: {
      quantity: number;
      employeeId: string;
      lotCode: string;
      date: string;
      markCompleted: boolean;
      consumeRawMaterial: boolean;
      notes: string;
    }
  ) => Promise<void>;
}

export function ProduceModal({ order, employees, onClose, onSubmit }: ProduceModalProps) {
  const [quantity, setQuantity] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [lotCode, setLotCode] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [markCompleted, setMarkCompleted] = useState(false);
  const [consumeRawMaterial, setConsumeRawMaterial] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (order) {
      const remaining = Math.max(1, order.plannedQty - order.producedQty);
      const validEmp = employees.find((e) => e.id === order.employeeId);
      const fallbackEmp = employees.find((e) => e.status === 'Ativo') || employees[0];
      setQuantity(String(remaining));
      setEmployeeId(validEmp?.id || fallbackEmp?.id || '');
      setLotCode('');
      setDate(new Date().toISOString().slice(0, 10));
      setMarkCompleted(false);
      setConsumeRawMaterial(true);
      setNotes('');
      setErrorMsg('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  if (!order) return null;

  const remaining = Math.max(0, order.plannedQty - order.producedQty);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericQty = parseLocaleNumber(quantity);
    if (!numericQty || numericQty <= 0) {
      setErrorMsg('Digite uma quantidade produzida maior que zero.');
      return;
    }
    const lot = lotCode.trim();
    if (!lot) {
      setErrorMsg('Informe o lote da quantidade produzida.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      await onSubmit(order.id, {
        quantity: numericQty,
        employeeId,
        lotCode: lot,
        date,
        markCompleted,
        consumeRawMaterial,
        notes,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao apontar produção.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={`Apontar Produção · ${order.opNumber}`}
      subtitle={`${order.productName} · Saldo pendente: ${formatNumber(remaining, 0)} ${order.unit}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{errorMsg}</div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Quantidade Produzida ({order.unit})
            </label>
            <input
              required
              type="text"
              inputMode="decimal"
              autoFocus
              value={quantity}
              onChange={(e) => setQuantity(sanitizeDecimalInput(e.target.value))}
              placeholder="Digite a quantidade"
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Data</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Responsável pelo Apontamento</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.sector})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Lote *</label>
            <input
              required
              type="text"
              value={lotCode}
              onChange={(e) => setLotCode(e.target.value)}
              placeholder="Ex: LT-104 ou 2026-01"
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Observações</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            placeholder="Ex: Lote entregue conforme especificação"
          />
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-3">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={consumeRawMaterial}
              onChange={(e) => setConsumeRawMaterial(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Baixar matéria-prima vinculada conforme ficha técnica do produto
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={markCompleted}
              onChange={(e) => setMarkCompleted(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Encerrar esta Ordem de Produção como Concluída após este apontamento
          </label>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Confirmar Apontamento'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
