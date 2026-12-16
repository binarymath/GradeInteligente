import React, { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

/**
 * Notificação não-bloqueante para substituir window.alert().
 */
const ToastBanner = ({ toast, onDismiss }) => {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, 4000);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const variants = {
    success: {
      container: 'bg-emerald-900 text-white border-emerald-700',
      Icon: CheckCircle2,
      iconClass: 'text-emerald-300',
    },
    warning: {
      container: 'bg-amber-900 text-white border-amber-700',
      Icon: AlertTriangle,
      iconClass: 'text-amber-300',
    },
    info: {
      container: 'bg-slate-900 text-white border-slate-700',
      Icon: Info,
      iconClass: 'text-blue-300',
    },
  };

  const style = variants[toast.type] || variants.success;
  const Icon = style.Icon;

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100%-2.5rem)] sm:w-auto">
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl ${style.container}`}
      >
        <Icon size={18} className={`${style.iconClass} shrink-0`} />
        <p className="text-sm font-medium leading-snug flex-1">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="text-white/70 hover:text-white p-0.5 rounded transition-colors shrink-0"
          aria-label="Fechar aviso"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};

export default ToastBanner;
