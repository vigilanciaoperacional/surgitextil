import { AlertTriangle, CheckCircle2, Clock, PlayCircle } from 'lucide-react';
import type { EmployeeStatus, OrderPriority, OrderStatus } from '../types';

export function OrderStatusText({ status }: { status: OrderStatus }) {
  if (status === 'Concluído') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        Concluído
      </span>
    );
  }
  if (status === 'Em Produção') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
        <PlayCircle className="h-3.5 w-3.5 shrink-0 text-blue-600" />
        Em Produção
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      Pendente
    </span>
  );
}

export function PriorityText({ priority }: { priority: OrderPriority }) {
  if (priority === 'Urgente') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
        Urgente
      </span>
    );
  }
  if (priority === 'Alta') {
    return <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Alta</span>;
  }
  return <span className="text-xs font-normal text-slate-600 whitespace-nowrap">Normal</span>;
}

export function EmployeeStatusText({ status }: { status: EmployeeStatus }) {
  if (status === 'Ativo') {
    return <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">Ativo</span>;
  }
  if (status === 'Férias') {
    return <span className="text-xs font-medium text-blue-700 whitespace-nowrap">Férias</span>;
  }
  return <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Afastado</span>;
}
