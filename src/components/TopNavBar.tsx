import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import type { NavModule, PublicAuthUser } from '../types';
import { getRoleLabel } from '../utils/authPresets';

export interface TopNavSubItem {
  id: NavModule;
  label: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface TopNavItem {
  id: NavModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Operação' | 'Cadastros' | 'Gestão';
  children?: TopNavSubItem[];
}

interface TopNavBarProps {
  items: TopNavItem[];
  activeModule: NavModule;
  currentUser: PublicAuthUser;
  hideLogout?: boolean;
  onSelectModule: (id: NavModule) => void;
  onLogout: () => void;
}

function BrandLogo() {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
        Surgitextil
      </span>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_eac08e1a.png"
      alt="Surgitextil"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className="h-7 w-auto object-contain shrink-0"
    />
  );
}

const GROUP_ORDER: Array<TopNavItem['group']> = ['Operação', 'Cadastros', 'Gestão'];

function isNavItemActive(item: TopNavItem, activeModule: NavModule): boolean {
  if (item.id === activeModule) return true;
  if (item.children && item.children.some((c) => c.id === activeModule)) return true;
  return false;
}

export function TopNavBar({
  items,
  activeModule,
  currentUser,
  hideLogout = false,
  onSelectModule,
  onLogout,
}: TopNavBarProps) {
  const [visibleCount, setVisibleCount] = useState<number>(items.length);
  const [moreOpen, setMoreOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<NavModule | null>(null);
  const [overflowExpandedId, setOverflowExpandedId] = useState<NavModule | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpandedId, setMobileExpandedId] = useState<NavModule | null>(null);

  const navWrapperRef = useRef<HTMLDivElement | null>(null);
  const measureItemRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const measureMoreRef = useRef<HTMLSpanElement | null>(null);
  const moreContainerRef = useRef<HTMLDivElement | null>(null);
  const dropdownContainerRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Índice onde ocorre a divisão central entre Operação e Cadastros/Gestão
  const splitIndex = useMemo(() => {
    const firstRightIdx = items.findIndex((item) => item.group !== 'Operação');
    return firstRightIdx > 0 ? firstRightIdx : -1;
  }, [items]);

  const recomputeOverflow = useCallback(() => {
    const wrapper = navWrapperRef.current;
    if (!wrapper) return;

    const availableWidth = wrapper.clientWidth;
    if (availableWidth <= 0) {
      setVisibleCount(items.length);
      return;
    }

    const gapPx = 2;
    const dividerPx = 17;
    const safetyPx = 8;
    const widths = items.map((_, idx) => {
      const el = measureItemRefs.current[idx];
      return el ? Math.ceil(el.getBoundingClientRect().width) : 108;
    });

    const hasSplitVisibleForAll = splitIndex > 0 && splitIndex < widths.length;
    const totalAll =
      widths.reduce((acc, w) => acc + w, 0) +
      Math.max(0, widths.length - 1) * gapPx +
      (hasSplitVisibleForAll ? dividerPx : 0);

    if (totalAll + safetyPx <= availableWidth) {
      setVisibleCount(items.length);
      return;
    }

    const moreWidth = measureMoreRef.current
      ? Math.ceil(measureMoreRef.current.getBoundingClientRect().width)
      : 88;

    const budget = availableWidth - moreWidth - gapPx - safetyPx;
    let used = 0;
    let count = 0;

    for (let i = 0; i < widths.length; i += 1) {
      const extraDivider = i === splitIndex && count > 0 ? dividerPx : 0;
      const nextUsed = count === 0 ? widths[i] : used + gapPx + extraDivider + widths[i];
      if (nextUsed <= budget) {
        used = nextUsed;
        count += 1;
      } else {
        break;
      }
    }

    setVisibleCount(count);
  }, [items, splitIndex]);

  useLayoutEffect(() => {
    recomputeOverflow();
  }, [recomputeOverflow]);

  useEffect(() => {
    const wrapper = navWrapperRef.current;
    if (!wrapper) return;

    const observer = new ResizeObserver(() => {
      recomputeOverflow();
    });
    observer.observe(wrapper);

    const onResize = () => recomputeOverflow();
    window.addEventListener('resize', onResize);

    let cancelled = false;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) recomputeOverflow();
      });
    }

    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [recomputeOverflow]);

  useEffect(() => {
    if (!moreOpen && !mobileMenuOpen && !openDropdownId) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setOpenDropdownId(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen, mobileMenuOpen, openDropdownId]);

  useEffect(() => {
    if (!moreOpen && !openDropdownId) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (moreOpen && moreContainerRef.current && !moreContainerRef.current.contains(target)) {
        setMoreOpen(false);
      }
      if (openDropdownId) {
        const activeContainer = dropdownContainerRefs.current[openDropdownId];
        if (activeContainer && !activeContainer.contains(target)) {
          setOpenDropdownId(null);
        }
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [moreOpen, openDropdownId]);

  const directItems = useMemo(() => items.slice(0, visibleCount), [items, visibleCount]);
  const overflowItems = useMemo(() => items.slice(visibleCount), [items, visibleCount]);
  const activeOverflowItem = useMemo(
    () => overflowItems.find((item) => isNavItemActive(item, activeModule)) || null,
    [overflowItems, activeModule]
  );

  useEffect(() => {
    if (overflowItems.length === 0 && moreOpen) {
      setMoreOpen(false);
    }
  }, [overflowItems.length, moreOpen]);

  const groupedMobileItems = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: items.filter((item) => item.group === group),
    })).filter((entry) => entry.items.length > 0);
  }, [items]);

  const handleSelect = (id: NavModule) => {
    onSelectModule(id);
    setMoreOpen(false);
    setOpenDropdownId(null);
    setOverflowExpandedId(null);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm no-print">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:gap-6 lg:px-8">
          {/* Zona 1: Marca e botão de menu mobile */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const activeParent = items.find((it) => it.children?.some((c) => c.id === activeModule));
                setMobileExpandedId(activeParent ? activeParent.id : null);
                setMobileMenuOpen(true);
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 lg:hidden"
              aria-label="Abrir menu de navegação"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (items[0]) {
                  const firstTarget = items[0].children?.[0]?.id || items[0].id;
                  handleSelect(firstTarget);
                }
              }}
              className="flex items-center text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
              aria-label="Ir para tela inicial"
            >
              <BrandLogo />
            </button>
          </div>

          {/* Zona 2: Barra horizontal única dividida no meio (Operação | Cadastros & Gestão) */}
          <div
            ref={navWrapperRef}
            className="relative hidden min-w-0 flex-1 items-center justify-center lg:flex"
          >
            <nav aria-label="Módulos do Sistema" className="flex h-16 items-center gap-0.5">
              {directItems.map((item, idx) => {
                const Icon = item.icon;
                const hasChildren = Boolean(item.children && item.children.length > 0);
                const isActive = isNavItemActive(item, activeModule);
                const isDropdownOpen = openDropdownId === item.id;
                const showDividerBefore = idx === splitIndex && idx > 0;

                return (
                  <React.Fragment key={item.id}>
                    {showDividerBefore && (
                      <span
                        aria-hidden="true"
                        className="mx-2 h-5 w-px shrink-0 bg-slate-200"
                      />
                    )}
                    {hasChildren && item.children ? (
                      <div
                        ref={(el) => {
                          dropdownContainerRefs.current[item.id] = el;
                        }}
                        className="relative flex h-16 items-center shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMoreOpen(false);
                            setOpenDropdownId((prev) => (prev === item.id ? null : item.id));
                          }}
                          aria-haspopup="menu"
                          aria-expanded={isDropdownOpen}
                          aria-current={isActive ? 'page' : undefined}
                          className={`relative flex h-16 items-center gap-1.5 px-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            isActive || isDropdownOpen
                              ? 'font-semibold text-blue-700'
                              : 'font-medium text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive || isDropdownOpen ? 'text-blue-700' : 'text-slate-400'
                            }`}
                          />
                          <span>{item.label}</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                              isDropdownOpen ? 'rotate-180 text-blue-700' : 'text-slate-400'
                            }`}
                          />
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-2 bottom-0 h-0.5 bg-blue-700"
                            />
                          )}
                        </button>

                        {isDropdownOpen && (
                          <div
                            role="menu"
                            aria-label={`Opções de ${item.label}`}
                            className="absolute left-0 top-[calc(100%-4px)] z-50 w-64 rounded-lg border border-slate-200 bg-white py-1.5 shadow-lg"
                          >
                            {item.children.map((sub) => {
                              const SubIcon = sub.icon;
                              const isSubActive = activeModule === sub.id;
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  role="menuitem"
                                  onClick={() => handleSelect(sub.id)}
                                  className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                                    isSubActive
                                      ? 'bg-blue-50/85 text-blue-700'
                                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                  }`}
                                >
                                  <SubIcon
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      isSubActive ? 'text-blue-700' : 'text-slate-400'
                                    }`}
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span
                                      className={`block text-[13px] leading-snug ${
                                        isSubActive ? 'font-semibold text-blue-700' : 'font-medium text-slate-800'
                                      }`}
                                    >
                                      {sub.label}
                                    </span>
                                    {sub.description && (
                                      <span className="mt-0.5 block text-[11px] leading-tight text-slate-400">
                                        {sub.description}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative flex h-16 items-center gap-1.5 px-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                          isActive
                            ? 'font-semibold text-blue-700'
                            : 'font-medium text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-2 bottom-0 h-0.5 bg-blue-700"
                          />
                        )}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}

              {overflowItems.length > 0 && (
                <div ref={moreContainerRef} className="relative flex h-16 items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenDropdownId(null);
                      setMoreOpen((prev) => !prev);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={moreOpen}
                    className={`relative flex h-16 items-center gap-1.5 px-2.5 text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      activeOverflowItem || moreOpen
                        ? 'font-semibold text-blue-700'
                        : 'font-medium text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span className="max-w-[180px] truncate">
                      {activeOverflowItem ? `Mais · ${activeOverflowItem.label}` : `Mais (${overflowItems.length})`}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                        moreOpen ? 'rotate-180' : ''
                      }`}
                    />
                    {activeOverflowItem && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2 bottom-0 h-0.5 bg-blue-700"
                      />
                    )}
                  </button>

                  {moreOpen && (
                    <div
                      role="menu"
                      aria-label="Mais módulos do sistema"
                      className="absolute right-0 top-[calc(100%-4px)] z-50 w-64 rounded-lg border border-slate-200 bg-white py-1.5 shadow-lg"
                    >
                      {overflowItems.map((item) => {
                        const Icon = item.icon;
                        const hasChildren = Boolean(item.children && item.children.length > 0);
                        const isActive = isNavItemActive(item, activeModule);
                        const isExpanded = overflowExpandedId === item.id;
                        return (
                          <React.Fragment key={item.id}>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                if (hasChildren) {
                                  setOverflowExpandedId((prev) => (prev === item.id ? null : item.id));
                                } else {
                                  handleSelect(item.id);
                                }
                              }}
                              className={`flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-[13px] transition-colors ${
                                isActive
                                  ? 'bg-blue-50/80 font-semibold text-blue-700'
                                  : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <Icon
                                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`}
                                />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {hasChildren ? (
                                <ChevronDown
                                  className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              ) : (
                                <span className="text-[11px] font-normal text-slate-400 shrink-0">
                                  {item.group}
                                </span>
                              )}
                            </button>
                            {hasChildren && isExpanded && item.children && (
                              <div className="border-y border-slate-100 bg-slate-50/60 py-1">
                                {item.children.map((sub) => {
                                  const SubIcon = sub.icon;
                                  const isSubActive = activeModule === sub.id;
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => handleSelect(sub.id)}
                                      className={`flex w-full items-center gap-2.5 pl-9 pr-3.5 py-2 text-left text-xs transition-colors ${
                                        isSubActive
                                          ? 'bg-blue-50 font-semibold text-blue-700'
                                          : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                      }`}
                                    >
                                      <SubIcon
                                        className={`h-3.5 w-3.5 shrink-0 ${
                                          isSubActive ? 'text-blue-700' : 'text-slate-400'
                                        }`}
                                      />
                                      <span className="truncate">{sub.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Zona 3: Usuário conectado + Sair */}
          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-semibold text-slate-800 whitespace-nowrap">{currentUser.name}</div>
              <div className="text-[11px] text-slate-500 whitespace-nowrap">
                {hideLogout ? (
                  <span>Acesso direto</span>
                ) : (
                  <>
                    {getRoleLabel(currentUser.rolePreset)} · <span className="font-mono">{currentUser.username}</span>
                  </>
                )}
              </div>
            </div>
            {!hideLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
                title="Encerrar sessão"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair
              </button>
            )}
          </div>
        </div>

        {/* Faixa oculta para medir largura real dos itens */}
        <div
          aria-hidden="true"
          className="pointer-events-none invisible fixed -top-[9999px] left-0 flex items-center gap-0.5"
        >
          {items.map((item, idx) => {
            const Icon = item.icon;
            const hasChildren = Boolean(item.children && item.children.length > 0);
            return (
              <span
                key={`measure-${item.id}`}
                ref={(el) => {
                  measureItemRefs.current[idx] = el;
                }}
                className="inline-flex h-16 items-center gap-1.5 px-2.5 text-[13px] font-semibold whitespace-nowrap shrink-0"
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {hasChildren && <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
              </span>
            );
          })}
          <span
            ref={measureMoreRef}
            className="inline-flex h-16 items-center gap-1.5 px-2.5 text-[13px] font-semibold whitespace-nowrap shrink-0"
          >
            <span className="max-w-[180px] truncate">
              {activeOverflowItem ? `Mais · ${activeOverflowItem.label}` : `Mais (${items.length})`}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
          </span>
        </div>
      </header>

      {/* Painel Mobile Agrupado (< lg) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print" role="dialog" aria-modal="true" aria-label="Menu do sistema">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex h-full w-80 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3">
              <div className="text-xs font-semibold text-slate-900">{currentUser.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {hideLogout ? (
                  'Acesso direto'
                ) : (
                  <>
                    {getRoleLabel(currentUser.rolePreset)} · <span className="font-mono">{currentUser.username}</span>
                  </>
                )}
              </div>
            </div>

            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Menu agrupado por área">
              {groupedMobileItems.map(({ group, items: groupItems }) => (
                <div key={group}>
                  <div className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400">{group}</div>
                  <ul className="space-y-1">
                    {groupItems.map((item) => {
                      const Icon = item.icon;
                      const hasChildren = Boolean(item.children && item.children.length > 0);
                      const isActive = isNavItemActive(item, activeModule);
                      const isExpanded = mobileExpandedId === item.id;
                      return (
                        <React.Fragment key={`mobile-${item.id}`}>
                          <li>
                            <button
                              type="button"
                              onClick={() => {
                                if (hasChildren) {
                                  setMobileExpandedId((prev) => (prev === item.id ? null : item.id));
                                } else {
                                  handleSelect(item.id);
                                }
                              }}
                              aria-expanded={hasChildren ? isExpanded : undefined}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-[13px] transition-colors whitespace-nowrap ${
                                isActive
                                  ? 'bg-blue-50 font-semibold text-blue-700'
                                  : 'font-medium text-slate-700 hover:bg-slate-100/80 hover:text-slate-900'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {hasChildren && (
                                <ChevronDown
                                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                                    isExpanded ? 'rotate-180 text-blue-700' : 'text-slate-400'
                                  }`}
                                />
                              )}
                            </button>
                          </li>
                          {hasChildren && isExpanded && item.children && (
                            <li className="pl-4">
                              <ul className="space-y-1 border-l border-slate-200 pl-3 py-0.5">
                                {item.children.map((sub) => {
                                  const SubIcon = sub.icon;
                                  const isSubActive = activeModule === sub.id;
                                  return (
                                    <li key={`mobile-sub-${sub.id}`}>
                                      <button
                                        type="button"
                                        onClick={() => handleSelect(sub.id)}
                                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs transition-colors whitespace-nowrap ${
                                          isSubActive
                                            ? 'bg-blue-50 font-semibold text-blue-700'
                                            : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                                        }`}
                                      >
                                        <SubIcon
                                          className={`h-3.5 w-3.5 shrink-0 ${
                                            isSubActive ? 'text-blue-700' : 'text-slate-400'
                                          }`}
                                        />
                                        <span className="truncate">{sub.label}</span>
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            </li>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>

            <div className="border-t border-slate-200 px-5 py-3.5 text-xs text-slate-500">
              <div className="font-semibold text-slate-800">Planta Industrial · Surgitextil</div>
              <div className="mt-1 text-[11px] text-slate-500">
                Desenvolvido por <strong className="font-semibold text-slate-800">Almir</strong>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
