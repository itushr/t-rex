import { useState, useEffect } from "react";
import { Trash2, X } from "lucide-react";
import { FileRecord } from "../../services/privateApi";

export interface DeleteConfirmModalProps {
  item: FileRecord | null;
  onClose: () => void;
  onConfirm: (item: FileRecord) => Promise<void>;
}

export function DeleteConfirmModal({ item, onClose, onConfirm }: DeleteConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setDeleting(false);
      setError(null);
    }
  }, [item]);

  if (!item) return null;

  const noun =
    item.type === "gameplay" ? "Gameplay" : item.type === "playback" ? "Autoplay" : "Model";
  const title = item.display_name || item.id;

  const handleConfirm = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm(item);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Delete ${noun}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[#0f0f11] text-white border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-400">
            <Trash2 className="size-4" />
            <span>Delete {noun}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delete confirmation"
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-neutral-300 leading-relaxed">
            Delete <span className="font-mono font-semibold text-white">{title}</span>? This will permanently remove the stored record and artifacts.
          </p>

          {error && <p className="text-xs text-red-400 font-mono">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={deleting}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DeleteConfirmModal;
