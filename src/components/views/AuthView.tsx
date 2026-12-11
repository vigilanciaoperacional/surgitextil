import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import type {
  AuthStatusResponse,
  NavModule,
  PublicAuthUser,
  UserActionPermissions,
  UserRolePreset,
} from '../../types';
import { getRolePresetConfig } from '../../utils/authPresets';
import { PermissionsSelector } from '../PermissionsSelector';

interface AuthViewProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (token: string, user: PublicAuthUser) => void;
}

function AuthBrandHeader() {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="flex flex-col items-center text-center">
      {!imgError ? (
        <img
          src="/assets/aistudio/image_eac08e1a.png"
          alt="Surgitextil"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-10 w-auto object-contain"
        />
      ) : (
        <span className="font-display text-xl font-bold tracking-tight text-slate-900">Surgitextil</span>
      )}
      <p className="mt-1.5 text-xs text-slate-500">Controle de Produção Têxtil · Acesso Restrito</p>
    </div>
  );
}

export function AuthView({ authStatus, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Setup inicial do administrador
  const [setupName, setSetupName] = useState('Administrador');
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [setupLoading, setSetupLoading] = useState(false);

  // Login normal
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Cadastro protegido na tela de login (exige senha do administrador)
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const defaultOperator = getRolePresetConfig('operador');
  const [regRolePreset, setRegRolePreset] = useState<UserRolePreset>('operador');
  const [regAllowedTabs, setRegAllowedTabs] = useState<NavModule[]>([...defaultOperator.allowedTabs]);
  const [regActions, setRegActions] = useState<UserActionPermissions>({ ...defaultOperator.actions });
  const [regError, setRegError] = useState('');
  const [regLoading, setRegLoading] = useState(false);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (setupPassword.length < 6) {
      setSetupError('A senha do administrador deve ter pelo menos 6 caracteres.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setSetupError('A confirmação da senha não confere.');
      return;
    }
    setSetupError('');
    setSetupLoading(true);
    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          name: setupName.trim() || 'Administrador',
          username: setupUsername.trim(),
          password: setupPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível configurar o administrador.');
      }
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Erro ao configurar administrador.');
    } finally {
      setSetupLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUsername.trim() || !loginPassword) {
      setLoginError('Informe seu login e sua senha.');
      return;
    }
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Login ou senha inválidos.');
      }
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Erro ao validar acesso.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword) {
      setRegError('Informe a senha do administrador para liberar o cadastro.');
      return;
    }
    if (!regName.trim()) {
      setRegError('Informe o nome completo do novo usuário.');
      return;
    }
    if (!regUsername.trim()) {
      setRegError('Informe o login de acesso do novo usuário.');
      return;
    }
    if (regPassword.length < 6) {
      setRegError('A senha do novo usuário deve ter pelo menos 6 caracteres.');
      return;
    }
    setRegError('');
    setRegLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          adminUsername: adminUsername.trim() || undefined,
          adminPassword,
          name: regName.trim(),
          username: regUsername.trim(),
          password: regPassword,
          rolePreset: regRolePreset,
          allowedTabs: regAllowedTabs,
          actions: regActions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível concluir o cadastro.');
      }
      onAuthenticated(data.token, data.user);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Erro ao cadastrar usuário.');
    } finally {
      setRegLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8 text-slate-900">
      <div className={`mx-auto w-full ${mode === 'register' && !authStatus.needsAdminSetup ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-6">
          <AuthBrandHeader />
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {authStatus.needsAdminSetup ? (
            <div className="p-6 sm:p-7">
              <div className="flex items-start gap-2.5 border-b border-slate-100 pb-4">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                <div>
                  <h1 className="text-base font-semibold text-slate-900">
                    Configurar Senha do Administrador
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Primeiro acesso detectado. Defina o login principal de administrador para proteger o sistema e autorizar novos cadastros.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSetupSubmit} className="mt-5 space-y-4">
                {setupError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {setupError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="setup-name" className="mb-1 block text-xs font-medium text-slate-700">
                      Nome do Administrador
                    </label>
                    <input
                      id="setup-name"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-username" className="mb-1 block text-xs font-medium text-slate-700">
                      Login de Acesso *
                    </label>
                    <input
                      id="setup-username"
                      required
                      autoComplete="username"
                      value={setupUsername}
                      onChange={(e) => setSetupUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-password" className="mb-1 block text-xs font-medium text-slate-700">
                    Senha do Administrador *
                  </label>
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      autoFocus
                      autoComplete="new-password"
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Mínimo de 6 caracteres"
                      className="w-full rounded-md border border-slate-300 py-2 pl-3 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={showSetupPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showSetupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-confirm" className="mb-1 block text-xs font-medium text-slate-700">
                    Confirmar Senha *
                  </label>
                  <input
                    id="setup-confirm"
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={setupLoading}
                  className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
                >
                  {setupLoading ? 'Configurando...' : 'Definir Administrador e Entrar'}
                </button>
              </form>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setRegError('');
                  }}
                  className={`flex items-center justify-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'border-blue-700 bg-white text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLoginError('');
                  }}
                  className={`flex items-center justify-center gap-2 border-b-2 px-4 py-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'border-blue-700 bg-white text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Cadastrar Novo Login
                </button>
              </div>

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4 p-6 sm:p-7">
                  <div>
                    <h1 className="text-base font-semibold text-slate-900">Acesso ao Sistema</h1>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Entre com seu login e senha (ou com o acesso do administrador).
                    </p>
                  </div>

                  {loginError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {loginError}
                    </div>
                  )}

                  <div>
                    <label htmlFor="login-username" className="mb-1 block text-xs font-medium text-slate-700">
                      Login
                    </label>
                    <input
                      id="login-username"
                      required
                      autoFocus
                      autoComplete="username"
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                      placeholder="Ex: admin ou joao.silva"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-slate-700">
                      Senha
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Digite sua senha"
                        className="w-full rounded-md border border-slate-300 py-2 pl-3 pr-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        aria-label={showLoginPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showLoginPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loginLoading}
                    className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
                  >
                    {loginLoading ? 'Validando acesso...' : 'Entrar no Sistema'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="space-y-5 p-6 sm:p-7">
                  <div>
                    <h1 className="text-base font-semibold text-slate-900">
                      Cadastrar Novo Login com Prioridades
                    </h1>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Para criar um novo acesso, informe a senha do administrador e defina o que este usuário pode fazer.
                    </p>
                  </div>

                  {regError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {regError}
                    </div>
                  )}

                  {/* Autorização do Administrador */}
                  <div className="rounded-md border border-amber-200 bg-amber-50/50 p-4">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-amber-900">
                      <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                      Autorização do Administrador (Obrigatória)
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="reg-admin-user" className="mb-1 block text-[11px] font-medium text-slate-700">
                          Login do Admin (opcional)
                        </label>
                        <input
                          id="reg-admin-user"
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                          placeholder="Opcional (ex: admin)"
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-admin-pass" className="mb-1 block text-[11px] font-medium text-slate-700">
                          Senha do Administrador *
                        </label>
                        <div className="relative">
                          <input
                            id="reg-admin-pass"
                            type={showAdminPassword ? 'text' : 'password'}
                            required
                            autoComplete="off"
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                            placeholder="Senha do administrador"
                            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-3 pr-9 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminPassword((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                            aria-label={showAdminPassword ? 'Ocultar senha do administrador' : 'Mostrar senha do administrador'}
                          >
                            {showAdminPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Dados do Novo Usuário */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="reg-name" className="mb-1 block text-xs font-medium text-slate-700">
                        Nome Completo *
                      </label>
                      <input
                        id="reg-name"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Ex: Maria Souza"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-username" className="mb-1 block text-xs font-medium text-slate-700">
                        Novo Login *
                      </label>
                      <input
                        id="reg-username"
                        required
                        autoComplete="off"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                        placeholder="Ex: maria.souza"
                        className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-password" className="mb-1 block text-xs font-medium text-slate-700">
                        Senha do Novo Login *
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Mín. 6 caracteres"
                          className="w-full rounded-md border border-slate-300 py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          aria-label={showRegPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          {showRegPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Prioridade e Permissões */}
                  <PermissionsSelector
                    rolePreset={regRolePreset}
                    allowedTabs={regAllowedTabs}
                    actions={regActions}
                    onChange={({ rolePreset, allowedTabs, actions }) => {
                      setRegRolePreset(rolePreset);
                      setRegAllowedTabs(allowedTabs);
                      setRegActions(actions);
                    }}
                  />

                  <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 sm:flex-row">
                    <button
                      type="button"
                      disabled={regLoading}
                      onClick={() => setMode('login')}
                      className="rounded-md border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Voltar ao Login
                    </button>
                    <button
                      type="submit"
                      disabled={regLoading}
                      className="rounded-md bg-blue-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
                    >
                      {regLoading ? 'Cadastrando...' : 'Autorizar e Criar Login'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          Surgitextil · Desenvolvido por Almir
        </p>
      </div>
    </div>
  );
}
