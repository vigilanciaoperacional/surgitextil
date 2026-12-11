import React, { useMemo, useState } from 'react';
import { Factory, Pencil, Plus, Search } from 'lucide-react';
import type {
  Employee,
  EmployeeSector,
  EmployeeStatus,
  MachineStatus,
  MachineUnit,
  ProductionLog,
  UserActionPermissions,
} from '../../types';
import { formatNumber } from '../../utils/format';
import { Modal } from '../Modal';
import { EmployeeStatusText } from '../StatusLabel';

interface FuncionariosViewProps {
  employees: Employee[];
  machines: MachineUnit[];
  logs: ProductionLog[];
  permissions?: UserActionPermissions;
  onCreateEmployee: (payload: Partial<Employee>) => Promise<void>;
  onUpdateEmployee: (id: string, payload: Partial<Employee>) => Promise<void>;
}

const LEGACY_PLACEHOLDER_SECTORS = new Set([
  'Tecelagem',
  'Malharia',
  'Tinturaria',
  'Acabamento',
  'Qualidade',
]);

function MachineBoardStatusText({ status }: { status: MachineStatus }) {
  if (status === 'Em Operação') {
    return <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">Em Operação</span>;
  }
  if (status === 'Manutenção') {
    return <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Manutenção</span>;
  }
  return <span className="text-xs font-medium text-red-700 whitespace-nowrap">Parada</span>;
}

export function FuncionariosView({
  employees,
  machines,
  logs: _logs,
  permissions,
  onCreateEmployee,
  onUpdateEmployee,
}: FuncionariosViewProps) {
  const canManageCatalogs = permissions?.canManageCatalogs ?? true;
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'Todos' | EmployeeSector>('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [badge, setBadge] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [sector, setSector] = useState<EmployeeSector>('');

  const filterSectors = useMemo(() => {
    const distinct = new Set<string>();
    for (const emp of employees) {
      const s = emp.sector.trim();
      if (s) distinct.add(s);
    }
    return Array.from(distinct).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [employees]);

  const suggestedSectors = useMemo(
    () => filterSectors.filter((s) => !LEGACY_PLACEHOLDER_SECTORS.has(s)),
    [filterSectors]
  );

  const filtered = employees.filter((e) => {
    const matchSec = sectorFilter === 'Todos' || e.sector === sectorFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.badge.toLowerCase().includes(q) ||
      e.role.toLowerCase().includes(q) ||
      e.sector.toLowerCase().includes(q);
    return matchSec && matchQ;
  });

  const activeProductionMachines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return machines.filter((m) => {
      const slots = [...m.coladores, ...m.arremates];
      const hasTeam = slots.some((slot) => Boolean(slot.operatorId));
      const isRelevant = hasTeam || m.status !== 'Parada' || Number(m.producedQty || 0) > 0;
      if (!isRelevant) return false;

      if (q) {
        const teamNames = slots.map((slot) => slot.operatorName).filter(Boolean).join(' ');
        const haystack = `${m.code} ${m.name} ${m.sector} ${m.materialName || ''} ${teamNames}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [machines, search]);

  const totalActiveMachinesQty = useMemo(
    () => activeProductionMachines.reduce((acc, m) => acc + Number(m.producedQty || 0), 0),
    [activeProductionMachines]
  );

  const openCreateModal = () => {
    setEditingEmployee(null);
    setBadge(`SUG-${String(employees.length + 61).padStart(3, '0')}`);
    setName('');
    setRole('');
    setSector('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setBadge(emp.badge);
    setName(emp.name);
    setRole(emp.role);
    setSector(emp.sector);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanRole = role.trim();
    const cleanSector = sector.trim();
    if (!cleanName || !cleanRole || !cleanSector) {
      setFormError('Preencha nome, cargo e setor do colaborador.');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      if (editingEmployee) {
        await onUpdateEmployee(editingEmployee.id, {
          badge: badge.trim().toUpperCase() || editingEmployee.badge,
          name: cleanName,
          role: cleanRole,
          sector: cleanSector,
        });
      } else {
        await onCreateEmployee({
          badge: badge.trim().toUpperCase(),
          name: cleanName,
          role: cleanRole,
          sector: cleanSector,
          status: 'Ativo',
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o colaborador.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Funcionários e Responsáveis</h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {employees.filter((e) => e.status === 'Ativo').length} colaboradores ativos cadastrados na operação
          </p>
        </div>
        {canManageCatalogs && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Cadastrar Funcionário
          </button>
        )}
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {(['Todos', ...filterSectors] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSectorFilter(sec)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                sectorFilter === sec ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar colaborador, setor ou matrícula..."
            className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Matrícula</th>
                <th className="px-4 py-3">Colaborador / Cargo</th>
                <th className="px-4 py-3">Setor</th>
                <th className="px-4 py-3">Máquinas Alocadas</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-6 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((emp) => {
                const assignedSlots = machines.flatMap((m) =>
                  [...m.coladores, ...m.arremates]
                    .filter((slot) => slot.operatorId === emp.id)
                    .map((slot) => ({
                      machine: m,
                      slotLabel: slot.label,
                    }))
                );
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                      {emp.badge}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{emp.name}</div>
                      <div className="text-xs text-slate-500">{emp.role}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{emp.sector}</td>
                    <td className="px-4 py-3.5">
                      {assignedSlots.length > 0 ? (
                        <div className="space-y-0.5">
                          {assignedSlots.map(({ machine, slotLabel }) => (
                            <div key={`${emp.id}-${machine.id}-${slotLabel}`} className="text-xs">
                              <span className="font-mono font-semibold text-slate-900">
                                {machine.reallocatedFrom
                                  ? `${machine.code} (temp. ${machine.reallocatedFrom.fromMachineCode})`
                                  : machine.code}
                              </span>
                              <span className="ml-1.5 text-slate-500">· {slotLabel}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="font-mono text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <EmployeeStatusText status={emp.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      {canManageCatalogs ? (
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            title={`Editar dados de ${emp.name}`}
                            aria-label={`Editar ${emp.name}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <select
                            value={emp.status}
                            onChange={(e) => onUpdateEmployee(emp.id, { status: e.target.value as EmployeeStatus })}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                            aria-label={`Alterar status de ${emp.name}`}
                          >
                            <option value="Ativo">Ativo</option>
                            <option value="Férias">Férias</option>
                            <option value="Afastado">Afastado</option>
                          </select>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Somente leitura</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Produção por Máquina e Equipe */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Factory className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Produção por Máquina e Equipe</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Quantidade contabilizada diretamente na máquina em que a equipe está produzindo
              </p>
            </div>
          </div>
          <div className="flex items-baseline gap-2 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
            <span>{activeProductionMachines.length} máquina(s)</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-blue-700">{formatNumber(totalActiveMachinesQty, 0)} un no turno</span>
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
              {activeProductionMachines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                    Nenhuma máquina com equipe alocada ou produção apontada no momento.
                  </td>
                </tr>
              ) : (
                activeProductionMachines.map((m) => {
                  const colNames = m.coladores.map((c) => c.operatorName).filter(Boolean);
                  const arrNames = m.arremates.map((a) => a.operatorName).filter(Boolean);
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
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {colNames.length > 0 ? colNames.join(' · ') : <span className="text-slate-400">Sem colador</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {arrNames.length > 0 ? arrNames.join(' · ') : <span className="text-slate-400">Sem arremate</span>}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        <div>{m.materialName || 'Material Padrão'}</div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          Meta {formatNumber(m.dailyGoal || 3300, 0)}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEmployee ? 'Editar Funcionário' : 'Cadastrar Funcionário'}
        subtitle="Informe o setor real da operação no cadastro do colaborador"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Matrícula</label>
              <input
                required
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Nome Completo</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do colaborador"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Cargo / Função</label>
            <input
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Ex.: Colador, Arrematador..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Setor</label>
            <input
              required
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              list="employee-sector-suggestions"
              placeholder="Digite o setor..."
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            <datalist id="employee-sector-suggestions">
              {suggestedSectors.map((sec) => (
                <option key={sec} value={sec} />
              ))}
            </datalist>
            <p className="mt-1 text-[11px] text-slate-400">
              Campo livre: os setores digitados passam a aparecer automaticamente como sugestão.
            </p>
          </div>

          {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}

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
              {saving ? 'Salvando...' : editingEmployee ? 'Salvar Alterações' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
