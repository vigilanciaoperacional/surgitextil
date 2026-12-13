import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ImagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  Employee,
  EmployeeSector,
  EmployeeStatus,
  EmployeeWarning,
  EmployeeWarningType,
  EmployeeWorkSide,
  MachineUnit,
  ProductionLog,
  UserActionPermissions,
} from '../../types';
import { formatDate, formatDateTime } from '../../utils/format';
import { Modal } from '../Modal';
import { EmployeeStatusText } from '../StatusLabel';

interface FuncionariosViewProps {
  employees: Employee[];
  employeeWarnings: EmployeeWarning[];
  machines: MachineUnit[];
  logs: ProductionLog[];
  permissions?: UserActionPermissions;
  onCreateEmployee: (payload: Partial<Employee>) => Promise<void>;
  onUpdateEmployee: (id: string, payload: Partial<Employee>) => Promise<void>;
  onCreateWarning: (
    employeeId: string,
    payload: { type: EmployeeWarningType; date: string; reason: string }
  ) => Promise<void>;
  onDeleteWarning: (employeeId: string, warningId: string) => Promise<void>;
}

const LEGACY_PLACEHOLDER_SECTORS = new Set([
  'Tecelagem',
  'Malharia',
  'Tinturaria',
  'Acabamento',
  'Qualidade',
]);

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function EmployeeAvatar({
  name,
  photoUrl,
  size = 'sm',
}: {
  name: string;
  photoUrl?: string;
  size?: 'sm' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dimClass = size === 'lg' ? 'h-16 w-16 rounded-lg text-base' : 'h-10 w-10 rounded-md text-xs';

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={`Foto de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dimClass} shrink-0 border border-slate-200 object-cover bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dimClass} flex shrink-0 items-center justify-center border border-slate-200 bg-slate-100 font-semibold text-slate-600`}
    >
      {getInitials(name)}
    </div>
  );
}

async function compressEmployeePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = objectUrl;
    });

    const targetSize = 240;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Navegador sem suporte para processar imagem.');
    }

    const srcSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - srcSide) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - srcSide) / 2));

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, targetSize, targetSize);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (!dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new Error('Não foi possível converter a imagem.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function warningTypeTextClass(type: EmployeeWarningType): string {
  if (type === 'Suspensão') return 'text-red-700';
  if (type === 'Escrita') return 'text-amber-700';
  return 'text-slate-800';
}

export function FuncionariosView({
  employees,
  employeeWarnings,
  machines,
  logs: _logs,
  permissions,
  onCreateEmployee,
  onUpdateEmployee,
  onCreateWarning,
  onDeleteWarning,
}: FuncionariosViewProps) {
  const canManageCatalogs = permissions?.canManageCatalogs ?? true;
  const canManageWarnings = Boolean(permissions?.canManageWarnings);
  const canDeleteWarnings = Boolean(permissions?.canDeleteRecords && permissions?.canManageWarnings);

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
  const [workSide, setWorkSide] = useState<EmployeeWorkSide>('Ambos');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modal de Ficha e Advertências
  const [warningsEmployeeId, setWarningsEmployeeId] = useState<string | null>(null);
  const [warningType, setWarningType] = useState<EmployeeWarningType>('Verbal');
  const [warningDate, setWarningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [warningReason, setWarningReason] = useState('');
  const [warningSaving, setWarningSaving] = useState(false);
  const [warningError, setWarningError] = useState('');
  const [deletingWarningId, setDeletingWarningId] = useState<string | null>(null);

  const warningsByEmployee = useMemo(() => {
    const map = new Map<string, EmployeeWarning[]>();
    for (const w of employeeWarnings) {
      const list = map.get(w.employeeId) || [];
      list.push(w);
      map.set(w.employeeId, list);
    }
    return map;
  }, [employeeWarnings]);

  const warningsTargetEmployee = useMemo(
    () => (warningsEmployeeId ? employees.find((e) => e.id === warningsEmployeeId) || null : null),
    [employees, warningsEmployeeId]
  );

  const targetEmployeeWarnings = useMemo(
    () => (warningsTargetEmployee ? warningsByEmployee.get(warningsTargetEmployee.id) || [] : []),
    [warningsTargetEmployee, warningsByEmployee]
  );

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
    const sideLabel = (e.workSide || 'Ambos').toLowerCase();
    const matchQ =
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.badge.toLowerCase().includes(q) ||
      e.role.toLowerCase().includes(q) ||
      e.sector.toLowerCase().includes(q) ||
      sideLabel.includes(q);
    return matchSec && matchQ;
  });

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
  const allocatedActiveCount = employees.filter((e) => e.status === 'Ativo' && assignedEmployeeIds.has(e.id)).length;
  const availableActiveCount = Math.max(0, activeEmployeesCount - allocatedActiveCount);

  const openCreateModal = () => {
    setEditingEmployee(null);
    setBadge(`SUG-${String(employees.length + 61).padStart(3, '0')}`);
    setName('');
    setRole('');
    setSector('');
    setWorkSide('Ambos');
    setPhotoUrl('');
    setFormError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setBadge(emp.badge);
    setName(emp.name);
    setRole(emp.role);
    setSector(emp.sector);
    setWorkSide(emp.workSide || 'Ambos');
    setPhotoUrl(emp.photoUrl || '');
    setFormError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setModalOpen(true);
  };

  const openWarningsModal = (emp: Employee) => {
    setWarningsEmployeeId(emp.id);
    setWarningType('Verbal');
    setWarningDate(new Date().toISOString().slice(0, 10));
    setWarningReason('');
    setWarningError('');
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setPhotoProcessing(true);
    try {
      const compressed = await compressEmployeePhoto(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao processar a imagem.');
    } finally {
      setPhotoProcessing(false);
    }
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
          workSide,
          photoUrl,
        });
      } else {
        await onCreateEmployee({
          badge: badge.trim().toUpperCase(),
          name: cleanName,
          role: cleanRole,
          sector: cleanSector,
          status: 'Ativo',
          workSide,
          photoUrl: photoUrl || undefined,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o colaborador.');
    } finally {
      setSaving(false);
    }
  };

  const handleWarningSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warningsTargetEmployee) return;
    const cleanReason = warningReason.trim();
    if (cleanReason.length < 3) {
      setWarningError('Informe o motivo detalhado da advertência.');
      return;
    }
    setWarningError('');
    setWarningSaving(true);
    try {
      await onCreateWarning(warningsTargetEmployee.id, {
        type: warningType,
        date: warningDate,
        reason: cleanReason,
      });
      setWarningReason('');
      setWarningType('Verbal');
      setWarningDate(new Date().toISOString().slice(0, 10));
    } catch (err) {
      setWarningError(err instanceof Error ? err.message : 'Não foi possível registrar a advertência.');
    } finally {
      setWarningSaving(false);
    }
  };

  const handleDeleteWarning = async (warningId: string) => {
    if (!warningsTargetEmployee || deletingWarningId) return;
    setDeletingWarningId(warningId);
    setWarningError('');
    try {
      await onDeleteWarning(warningsTargetEmployee.id, warningId);
    } catch (err) {
      setWarningError(err instanceof Error ? err.message : 'Não foi possível remover a advertência.');
    } finally {
      setDeletingWarningId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Faixa de Resumo: Colaboradores */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="truncate text-[11px] font-medium text-slate-500">Colaboradores Ativos</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
              {activeEmployeesCount} / {employees.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Cadastro geral</span>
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
            <div className="truncate text-[11px] font-medium text-slate-500">Advertências</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-amber-700 tabular-nums">
              {employeeWarnings.length}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">Prontuário disciplinar</span>
        </div>
      </section>

      <div id="colaboradores-lista" className="scroll-mt-20 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Funcionários e Responsáveis</h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {activeEmployeesCount} colaboradores ativos · Lado de trabalho, máquina alocada e histórico disciplinar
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
                <th className="px-4 py-3">Lado</th>
                <th className="px-4 py-3">Máquinas Alocadas</th>
                <th className="px-4 py-3">Advertências</th>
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
                const empWarnings = warningsByEmployee.get(emp.id) || [];
                const hasSuspension = empWarnings.some((w) => w.type === 'Suspensão');
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                      {emp.badge}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openWarningsModal(emp)}
                          className="shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded-md"
                          title={`Abrir ficha de ${emp.name}`}
                        >
                          <EmployeeAvatar name={emp.name} photoUrl={emp.photoUrl} size="sm" />
                        </button>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">{emp.name}</div>
                          <div className="text-xs text-slate-500">{emp.role}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">{emp.sector}</td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {emp.workSide || 'Ambos'}
                    </td>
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
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {empWarnings.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => openWarningsModal(emp)}
                          className={`text-left text-xs font-medium hover:underline tabular-nums ${
                            hasSuspension ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {empWarnings.length}{' '}
                          {empWarnings.length === 1 ? 'advertência' : 'advertências'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Nenhuma</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <EmployeeStatusText status={emp.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openWarningsModal(emp)}
                          title={`Ver ficha e advertências de ${emp.name}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          {canManageWarnings ? 'Advertência' : 'Ficha'}
                        </button>
                        {canManageCatalogs && (
                          <>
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
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Cadastrar / Editar Funcionário */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingEmployee ? 'Editar Funcionário' : 'Cadastrar Funcionário'}
        subtitle="Informe os dados e envie a foto do colaborador pelo computador ou galeria"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Foto do Colaborador */}
          <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center">
            <EmployeeAvatar name={name || 'Colaborador'} photoUrl={photoUrl} size="lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-xs font-medium text-slate-800">Foto do Funcionário</div>
                <p className="text-[11px] text-slate-500">
                  Envie uma imagem do computador ou da galeria (JPG, PNG ou WebP).
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={photoProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-blue-700" />
                  {photoProcessing ? 'Processando...' : photoUrl ? 'Trocar Foto' : 'Escolher Foto'}
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrl('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remover
                  </button>
                )}
              </div>
            </div>
          </div>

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

          <div>
            <span className="mb-1 block text-xs font-medium text-slate-700">Lado na Máquina</span>
            <div
              role="group"
              aria-label="Selecionar lado de atuação na máquina"
              className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1"
            >
              {(['Esquerdo', 'Direito', 'Ambos'] as const).map((side) => {
                const selected = workSide === side;
                return (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setWorkSide(side)}
                    className={`rounded px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-white font-semibold text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {side === 'Ambos' ? 'Ambos os lados' : `Lado ${side}`}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Define se o colaborador atua no lado esquerdo, direito ou em ambos os lados da máquina.
            </p>
          </div>

          {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}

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
              disabled={saving || photoProcessing}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {saving ? 'Salvando...' : editingEmployee ? 'Salvar Alterações' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ficha e Advertências do Funcionário */}
      <Modal
        open={Boolean(warningsTargetEmployee)}
        onClose={() => {
          if (!warningSaving) setWarningsEmployeeId(null);
        }}
        title={warningsTargetEmployee ? `Ficha e Advertências · ${warningsTargetEmployee.name}` : 'Advertências'}
        subtitle="Prontuário do colaborador com foto, registro e histórico disciplinar"
        maxWidth="max-w-2xl"
      >
        {warningsTargetEmployee && (
          <div className="space-y-5">
            {/* Cabeçalho do Colaborador */}
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
              <EmployeeAvatar
                name={warningsTargetEmployee.name}
                photoUrl={warningsTargetEmployee.photoUrl}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-mono text-xs font-semibold text-blue-700">
                    {warningsTargetEmployee.badge}
                  </span>
                  <span className="text-base font-semibold text-slate-900">
                    {warningsTargetEmployee.name}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{warningsTargetEmployee.role}</span>
                  <span aria-hidden="true">·</span>
                  <span>{warningsTargetEmployee.sector}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {warningsTargetEmployee.workSide === 'Ambos' || !warningsTargetEmployee.workSide
                      ? 'Ambos os lados'
                      : `Lado ${warningsTargetEmployee.workSide}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <EmployeeStatusText status={warningsTargetEmployee.status} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-600 tabular-nums">
                  <span>
                    Verbal: {targetEmployeeWarnings.filter((w) => w.type === 'Verbal').length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Escrita: {targetEmployeeWarnings.filter((w) => w.type === 'Escrita').length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-red-700">
                    Suspensão: {targetEmployeeWarnings.filter((w) => w.type === 'Suspensão').length}
                  </span>
                </div>
              </div>
            </div>

            {warningError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {warningError}
              </div>
            )}

            {/* Formulário de Nova Advertência */}
            {canManageWarnings && (
              <form
                onSubmit={handleWarningSubmit}
                className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="text-xs font-semibold text-slate-900">Registrar Nova Advertência</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="warn-type" className="mb-1 block text-xs font-medium text-slate-700">
                      Tipo *
                    </label>
                    <select
                      id="warn-type"
                      value={warningType}
                      onChange={(e) => setWarningType(e.target.value as EmployeeWarningType)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="Verbal">Advertência Verbal</option>
                      <option value="Escrita">Advertência Escrita</option>
                      <option value="Suspensão">Suspensão</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="warn-date" className="mb-1 block text-xs font-medium text-slate-700">
                      Data da Ocorrência *
                    </label>
                    <input
                      id="warn-date"
                      type="date"
                      required
                      value={warningDate}
                      onChange={(e) => setWarningDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="warn-reason" className="mb-1 block text-xs font-medium text-slate-700">
                    Motivo / Descrição *
                  </label>
                  <textarea
                    id="warn-reason"
                    required
                    rows={2}
                    value={warningReason}
                    onChange={(e) => setWarningReason(e.target.value)}
                    placeholder="Descreva o ocorrido (ex.: atraso recorrente, uso incorreto de EPI, falha operacional)..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={warningSaving}
                    className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {warningSaving ? 'Registrando...' : 'Registrar Advertência'}
                  </button>
                </div>
              </form>
            )}

            {/* Histórico de Advertências */}
            <div>
              <h4 className="mb-2 text-xs font-semibold text-slate-800">
                Histórico de Advertências ({targetEmployeeWarnings.length})
              </h4>
              {targetEmployeeWarnings.length === 0 ? (
                <div className="rounded-md border border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
                  Nenhuma advertência registrada para este colaborador.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                  {targetEmployeeWarnings.map((w) => (
                    <div key={w.id} className="flex items-start justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                          <span className={`font-semibold ${warningTypeTextClass(w.type)}`}>
                            {w.type}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-slate-700 tabular-nums">
                            {formatDate(w.date)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-500">
                            Aplicada por <strong className="font-medium text-slate-700">{w.appliedByName}</strong> (
                            <span className="font-mono">{w.appliedByUsername}</span>)
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700">{w.reason}</p>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          Registrada em {formatDateTime(w.createdAt)}
                        </div>
                      </div>
                      {canDeleteWarnings && (
                        <button
                          type="button"
                          disabled={deletingWarningId === w.id}
                          onClick={() => handleDeleteWarning(w.id)}
                          title="Excluir advertência"
                          aria-label="Excluir advertência"
                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setWarningsEmployeeId(null)}
                className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
