import { useState, useEffect, FormEvent } from "react";
import { Pencil, X } from "lucide-react";

export interface RenameModalProps {
  item: any | null;
  onClose: () => void;
  onConfirm: (item: any, newName: string) => Promise<void>;
}

export function RenameModal({ item, onClose, onConfirm }: RenameModalProps) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const current =
      item.display_name ||
      (item.kind === "gameplay"
        ? item.sr_no
          ? `Gameplay #${item.sr_no}`
          : item.name
        : item.kind === "playback"
          ? item.sr_no
            ? `Autoplay #${item.sr_no}`
            : item.filename || item.name
          : item.sr_no
            ? `Model #${item.sr_no}`
            : item.name);
    setName(String(current || ""));
    setError(null);
    setSaving(false);
  }, [item]);

  if (!item) return null;

  const noun =
    item.kind === "gameplay" ? "Gameplay" : item.kind === "playback" ? "Autoplay" : "Model";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Name cannot be empty");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirm(item, trimmed);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to rename");
    } finally {
      setSaving(false);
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
        aria-label={`Rename ${noun}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[#0f0f11] text-white border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Pencil className="size-4 text-neutral-400" />
            <span>Rename {noun}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rename modal"
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="dashboard-rename-input" className="block text-xs font-mono text-neutral-400">
              Display Name
            </label>
            <input
              id="dashboard-rename-input"
              type="text"
              autoFocus
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs font-mono text-white focus:outline-none focus:border-white"
              placeholder={`Enter ${noun.toLowerCase()} name...`}
            />
          </div>

          {error && <p className="text-xs text-red-400 font-mono">{error}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-white text-black hover:bg-neutral-200 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default RenameModal;
