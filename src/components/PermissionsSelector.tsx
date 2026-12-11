import React from 'react';
import type { NavModule, UserActionPermissions, UserRolePreset } from '../types';
import {
  ACTION_PERMISSIONS,
  APP_TABS,
  ROLE_PRESETS,
  getRolePresetConfig,
} from '../utils/authPresets';

interface PermissionsSelectorProps {
  rolePreset: UserRolePreset;
  allowedTabs: NavModule[];
  actions: UserActionPermissions;
  onChange: (next: {
    rolePreset: UserRolePreset;
    allowedTabs: NavModule[];
    actions: UserActionPermissions;
  }) => void;
  compact?: boolean;
}

function matchesPreset(
  presetId: Exclude<UserRolePreset, 'personalizado'>,
  tabs: NavModule[],
  actions: UserActionPermissions
): boolean {
  const cfg = getRolePresetConfig(presetId);
  if (tabs.length !== cfg.allowedTabs.length) return false;
  const tabSet = new Set(tabs);
  if (!cfg.allowedTabs.every((t) => tabSet.has(t))) return false;
  return (Object.keys(cfg.actions) as Array<keyof UserActionPermissions>).every(
    (k) => cfg.actions[k] === actions[k]
  );
}

function resolveMatchingPreset(
  preferredPreset: UserRolePreset,
  tabs: NavModule[],
  actions: UserActionPermissions
): UserRolePreset {
  if (preferredPreset !== 'personalizado' && matchesPreset(preferredPreset, tabs, actions)) {
    return preferredPreset;
  }
  const exact = ROLE_PRESETS.find((p) => matchesPreset(p.id, tabs, actions));
  return exact ? exact.id : 'personalizado';
}

export function PermissionsSelector({
  rolePreset,
  allowedTabs,
  actions,
  onChange,
  compact = false,
}: PermissionsSelectorProps) {
  const handleSelectPreset = (presetId: Exclude<UserRolePreset, 'personalizado'>) => {
    const cfg = getRolePresetConfig(presetId);
    onChange({
      rolePreset: cfg.id,
      allowedTabs: [...cfg.allowedTabs],
      actions: { ...cfg.actions },
    });
  };

  const handleToggleTab = (tabId: NavModule) => {
    if (tabId === 'usuarios') {
      const nextCanManage = !actions.canManageUsers;
      const nextActions: UserActionPermissions = { ...actions, canManageUsers: nextCanManage };
      const nextTabs: NavModule[] = nextCanManage
        ? Array.from(new Set<NavModule>([...allowedTabs, 'usuarios']))
        : allowedTabs.filter((t) => t !== 'usuarios');
      const ensuredTabs: NavModule[] = nextTabs.length > 0 ? nextTabs : ['controle'];
      onChange({
        rolePreset: resolveMatchingPreset(rolePreset, ensuredTabs, nextActions),
        allowedTabs: ensuredTabs,
        actions: nextActions,
      });
      return;
    }

    const exists = allowedTabs.includes(tabId);
    const nextTabs = exists ? allowedTabs.filter((t) => t !== tabId) : [...allowedTabs, tabId];
    if (nextTabs.length === 0) return; // Mantém ao menos 1 aba liberada
    onChange({
      rolePreset: resolveMatchingPreset(rolePreset, nextTabs, actions),
      allowedTabs: nextTabs,
      actions,
    });
  };

  const handleToggleAction = (key: keyof UserActionPermissions) => {
    const nextVal = !actions[key];
    const nextActions: UserActionPermissions = { ...actions, [key]: nextVal };
    let nextTabs = [...allowedTabs];
    if (key === 'canManageUsers') {
      nextTabs = nextVal
        ? Array.from(new Set([...nextTabs, 'usuarios']))
        : nextTabs.filter((t) => t !== 'usuarios');
      if (nextTabs.length === 0) nextTabs = ['controle'];
    }
    onChange({
      rolePreset: resolveMatchingPreset(rolePreset, nextTabs, nextActions),
      allowedTabs: nextTabs,
      actions: nextActions,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700">Perfil de Prioridade</span>
          {rolePreset === 'personalizado' && (
            <span className="text-[11px] font-medium text-blue-700">
              Ajustado manualmente (Personalizado)
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ROLE_PRESETS.map((preset) => {
            const selected = rolePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`rounded-md border px-3 py-2 text-left transition-colors ${
                  selected
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${selected ? 'text-blue-800' : 'text-slate-900'}`}>
                    {preset.label}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    Prioridade {preset.priorityOrder}
                  </span>
                </div>
                {!compact && (
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{preset.summary}</p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <div className="mb-2 text-xs font-semibold text-slate-800">Abas Liberadas</div>
          <div className="space-y-1.5">
            {APP_TABS.map((tab) => {
              const checked = allowedTabs.includes(tab.id);
              const onlyOneTabLeft = checked && allowedTabs.length === 1 && tab.id !== 'usuarios';
              return (
                <label
                  key={tab.id}
                  className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 hover:bg-white"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={onlyOneTabLeft}
                    onChange={() => handleToggleTab(tab.id)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800">{tab.label}</div>
                    {!compact && <div className="text-[11px] text-slate-500">{tab.description}</div>}
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50/50 p-3">
          <div className="mb-2 text-xs font-semibold text-slate-800">O que pode fazer</div>
          <div className="space-y-1.5">
            {ACTION_PERMISSIONS.map((perm) => {
              const checked = actions[perm.key];
              return (
                <label
                  key={perm.key}
                  className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 hover:bg-white"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleAction(perm.key)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800">{perm.label}</div>
                    {!compact && <div className="text-[11px] text-slate-500">{perm.description}</div>}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
