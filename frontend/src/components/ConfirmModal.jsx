import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";

export default function ConfirmModal({
  open,
  title = "Are you sure?",
  description = "",
  confirmLabel = "Confirm",
  danger = true,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCancel?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="card modal-panel" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
        <div className="flex gap-3">
          <span className={`feature-icon shrink-0 ${danger ? "tone-rose" : "tone-violet"}`}><AlertTriangle size={20} aria-hidden="true" /></span>
          <div>
            <h3 id="confirm-title" className="font-bold text-lg text-slate-900">{title}</h3>
            {description && <p className="text-slate-500 text-sm mt-1">{description}</p>}
          </div>
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <button ref={cancelRef} onClick={onCancel} className="btn-secondary text-sm">Cancel</button>
          <button onClick={onConfirm} className={danger ? "btn-danger text-sm" : "btn-primary text-sm"}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
