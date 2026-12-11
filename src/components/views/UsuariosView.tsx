import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Shield, Trash2 } from 'lucide-react';
import type {
  NavModule,
  PublicAuthUser,
  UserActionPermissions,
  UserRolePreset,
} from '../../types';
import {
  ACTION_PERMISSIONS,
  APP_TABS,
  getRoleLabel,
  getRolePresetConfig,
} from '../../utils/authPresets';
import { formatDateTime } from '../../utils/format';
import { Modal } from '../Modal';
import { PermissionsSelector } from '../PermissionsSelector';

interface UsuariosViewProps {
  users: PublicAuthUser[];
  currentUserId: string;
  onCreateUser: (payload: {
    name: string;
    username: string;
    password: string;
    rolePreset: UserRolePreset;
    allowedTabs: NavModule[];
    actions: UserActionPermissions;
  }) => Promise<void>;
  onUpdateUser: (
    id: string,
    payload: {
      name: string;
      password?: string;
      rolePreset: UserRolePreset;
      allowedTabs: NavModule[];
      actions: UserActionPermissions;
      active: boolean;
    }
  ) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
}

export function UsuariosView({
  users,
  currentUserId,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
}: UsuariosViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicAuthUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [active, setActive] = useState(true);
  const [rolePreset, setRolePreset] = useState<UserRolePreset>('operador');
  const [allowedTabs, setAllowedTabs] = useState<NavModule[]>([...getRolePresetConfig('operador').allowedTabs]);
  const [actions, setActions] = useState<UserActionPermissions>({ ...getRolePresetConfig('operador').actions });

  const [deletingUser, setDeletingUser] = useState<PublicAuthUser | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const openCreateModal = () => {
    const preset = getRolePresetConfig('operador');
    setEditingUser(null);
    setName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setActive(true);
    setRolePreset('operador');
    setAllowedTabs([...preset.allowedTabs]);
    setActions({ ...preset.actions });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (u: PublicAuthUser) => {
    setEditingUser(u);
    setName(u.name);
    setUsername(u.username);
    setPassword('');
    setShowPassword(false);
    setActive(u.active);
    setRolePreset(u.rolePreset);
    setAllowedTabs([...u.allowedTabs]);
    setActions({ ...u.actions });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanName) {
      setFormError('Informe o nome do usuário.');
      return;
    }
    if (!editingUser && !cleanUsername) {
      setFormError('Informe o login de acesso.');
      return;
    }
    if (!editingUser && password.length < 6) {
      setFormError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (editingUser && password.length > 0 && password.length < 6) {
      setFormError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      if (editingUser) {
        await onUpdateUser(editingUser.id, {
          name: cleanName,
          password: password || undefined,
          rolePreset,
          allowedTabs,
          actions,
          active,
        });
      } else {
        await onCreateUser({
          name: cleanName,
          username: cleanUsername,
          password,
          rolePreset,
          allowedTabs,
          actions,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível salvar o usuário.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser || deletingBusy) return;
    setDeletingBusy(true);
    try {
      await onDeleteUser(deletingUser.id);
      setDeletingUser(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  const activeUsersCount = users.filter((u) => u.active).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Usuários e Permissões</h2>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {users.length} login(s) cadastrado(s) · {activeUsersCount} ativo(s) · Controle de prioridades e abas liberadas
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Novo Login
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-6 py-3 whitespace-nowrap">Usuário</th>
                <th className="px-4 py-3 whitespace-nowrap">Login</th>
                <th className="px-4 py-3 whitespace-nowrap">Prioridade</th>
                <th className="px-4 py-3 whitespace-nowrap">Abas Liberadas</th>
                <th className="px-4 py-3 whitespace-nowrap">Permissões</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-6 py-3 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-500">
                    Nenhum usuário cadastrado ainda.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const enabledPerms = ACTION_PERMISSIONS.filter((p) => u.actions[p.key]).map((p) => p.label);
                  const tabNames = APP_TABS.filter((t) => u.allowedTabs.includes(t.id)).map((t) => t.label);
                  return (
                    <tr key={u.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-1.5 font-medium text-slate-900">
                          <span>{u.name}</span>
                          {isSelf && (
                            <span className="font-mono text-[10px] font-semibold text-blue-700">(Você)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Criado em {formatDateTime(u.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                        {u.username}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            u.rolePreset === 'admin'
                              ? 'text-blue-700'
                              : u.rolePreset === 'supervisor'
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                          }`}
                        >
                          <Shield className="h-3 w-3 shrink-0" />
                          {getRoleLabel(u.rolePreset)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {u.allowedTabs.length}
                        </span>
                        <span className="text-slate-400"> · </span>
                        <span className="text-slate-600">{tabNames.join(', ')}</span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">
                        {enabledPerms.length > 0 ? (
                          enabledPerms.join(' · ')
                        ) : (
                          <span className="text-slate-400">Somente leitura</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            u.active ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {u.active ? 'Ativo' : 'Desativado'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Editar ${u.name}`}
                            title="Editar login e permissões"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => setDeletingUser(u)}
                              className="rounded p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                              aria-label={`Excluir ${u.name}`}
                              title="Excluir login"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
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

      {/* Modal Criar / Editar Usuário */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editingUser ? `Editar Login · ${editingUser.username}` : 'Cadastrar Novo Login'}
        subtitle="Defina a prioridade do usuário, quais abas ele acessa e quais ações pode executar"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="usr-name" className="mb-1 block text-xs font-medium text-slate-700">
                Nome Completo *
              </label>
              <input
                id="usr-name"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Carlos Lima"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="usr-username" className="mb-1 block text-xs font-medium text-slate-700">
                Login *
              </label>
              <input
                id="usr-username"
                required
                disabled={Boolean(editingUser)}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                placeholder="Ex: carlos.lima"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="usr-password" className="mb-1 block text-xs font-medium text-slate-700">
                {editingUser ? 'Nova Senha (opcional)' : 'Senha *'}
              </label>
              <div className="relative">
                <input
                  id="usr-password"
                  type={showPassword ? 'text' : 'password'}
                  required={!editingUser}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingUser ? 'Deixe vazio para manter' : 'Mín. 6 caracteres'}
                  className="w-full rounded-md border border-slate-300 py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {editingUser && (
            <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-medium text-slate-800">Situação do Login</div>
                <div className="text-[11px] text-slate-500">
                  Logins desativados não conseguem entrar no sistema
                </div>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                {active ? 'Ativo' : 'Desativado'}
              </label>
            </div>
          )}

          <PermissionsSelector
            rolePreset={rolePreset}
            allowedTabs={allowedTabs}
            actions={actions}
            onChange={(next) => {
              setRolePreset(next.rolePreset);
              setAllowedTabs(next.allowedTabs);
              setActions(next.actions);
            }}
          />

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
              {saving ? 'Salvando...' : editingUser ? 'Salvar Permissões' : 'Cadastrar Login'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Exclusão */}
      <Modal
        open={Boolean(deletingUser)}
        onClose={() => {
          if (!deletingBusy) setDeletingUser(null);
        }}
        title={deletingUser ? `Excluir login ${deletingUser.username}?` : 'Excluir Login'}
        subtitle="O acesso deste usuário será revogado permanentemente"
        maxWidth="max-w-md"
      >
        {deletingUser && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              Deseja remover o login de <strong className="font-semibold text-slate-900">{deletingUser.name}</strong> (
              <span className="font-mono text-xs">{deletingUser.username}</span>)?
            </p>
            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingUser(null)}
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
