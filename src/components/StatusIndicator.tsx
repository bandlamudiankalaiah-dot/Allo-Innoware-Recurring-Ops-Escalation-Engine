import { AlertTriangle, CalendarClock, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { TaskStatus } from '../types/ops';

interface StatusIndicatorProps {
  status: TaskStatus;
}

export function StatusIndicator({ status }: StatusIndicatorProps) {
  switch (status) {
    case 'SCHEDULED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Scheduled</span>
        </span>
      );
    case 'DUE_TODAY':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Due Today</span>
        </span>
      );
    case 'OVERDUE':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Overdue</span>
        </span>
      );
    case 'OVERDUE_ALERTED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Overdue · Alert Sent</span>
        </span>
      );
    case 'OVERDUE_ACKED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
          <span>Overdue · Mgr Acked</span>
        </span>
      );
    case 'ESCALATED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-800 whitespace-nowrap">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Leadership Escalated</span>
        </span>
      );
  }
}
