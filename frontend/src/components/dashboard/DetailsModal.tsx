import { X, HardDrive, Lock, Gamepad2, Clock4, Cpu, Database, Film } from "lucide-react";
import { getGameDefinition } from "../../constants/games";
import { FileRecord } from "../../services/privateApi";
import { timeAgo } from "../../utils/time";

export interface DetailsModalProps {
  item: FileRecord | null;
  isLocal?: boolean;
  onClose: () => void;
}

export function DetailsModal({ item, isLocal = false, onClose }: DetailsModalProps) {
  if (!item) return null;

  const def = getGameDefinition(item.game || "");
  const kind = item.type;
  const meta = item.metadata || {};
  const info = meta.info || {};
  const ts = item.created_at;
  const createdFormatted = ts ? new Date(Number(ts) * 1000).toLocaleString() : "—";
  const title = item.display_name || item.id;

  const KindIcon = kind === "model" ? Cpu : kind === "gameplay" ? Database : Film;
  const modelType = meta.model_type || info.model_type || "unknown";
  const isRL = modelType === "q_learning" || modelType === "dqn";
  const actions: string[] = Array.isArray(info.actions) ? info.actions : [];
  const features: string[] = Array.isArray(info.features) ? info.features : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${title} Details`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#0f0f11] text-white border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0">
              {def?.thumbnail ? (
                <img src={def.thumbnail} alt={def.name} className="size-5 object-contain" />
              ) : (
                <Gamepad2 className="size-5 text-neutral-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">{title}</h2>
              <div className="flex items-center gap-2 text-[11px] text-neutral-400 mt-0.5">
                <span className="inline-flex items-center gap-1 capitalize">
                  <KindIcon className="size-3" /> {kind}
                </span>
                <span>·</span>
                <span>{def?.name || item.game || "Game"}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  {isLocal ? <HardDrive className="size-3" /> : <Lock className="size-3" />}
                  {isLocal ? "Local" : "Private"}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs font-mono">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
              <div className="text-[10px] text-neutral-400">File ID</div>
              <div className="text-white mt-0.5 truncate" title={item.id}>{item.id}</div>
            </div>
            <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
              <div className="text-[10px] text-neutral-400 flex items-center gap-1">
                <Clock4 className="size-2.5" /> Created
              </div>
              <div className="text-white mt-0.5 truncate" title={createdFormatted}>
                {ts ? `${timeAgo(ts)} (${createdFormatted})` : "—"}
              </div>
            </div>
          </div>

          {kind === "model" && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400">Model Type</div>
                  <div className="text-white mt-0.5 uppercase">
                    {String(modelType).replace(/_/g, " ")}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400">{isRL ? "Episodes" : "Accuracy"}</div>
                  <div className="text-emerald-400 font-semibold mt-0.5">
                    {isRL
                      ? info.tries !== undefined && info.tries !== null
                        ? `${Math.round(Number(info.tries))} tries`
                        : "—"
                      : info.accuracy !== undefined && info.accuracy !== null
                        ? `${Number(info.accuracy).toFixed(2)}%`
                        : "—"}
                  </div>
                </div>
              </div>

              {actions.length > 0 && (
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400 mb-1.5">Actions ({actions.length})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {actions.map((act) => (
                      <span
                        key={act}
                        className="px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-[11px] uppercase text-neutral-200"
                      >
                        {act}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {features.length > 0 && (
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400 mb-1.5">Features ({features.length})</div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {features.map((feat) => (
                      <span
                        key={feat}
                        className="px-2 py-0.5 rounded bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-300"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {kind === "gameplay" && (
            <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
              <div className="text-[10px] text-neutral-400">Recorded Samples</div>
              <div className="text-white text-sm font-semibold mt-0.5">
                {info.samples_count ?? "—"} frames
              </div>
            </div>
          )}

          {kind === "playback" && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                <div className="text-[10px] text-neutral-400">Model</div>
                <div className="text-white mt-0.5 truncate">{info.model_name || "—"}</div>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                <div className="text-[10px] text-neutral-400">Steps</div>
                <div className="text-white mt-0.5">{info.count ?? "—"}</div>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                <div className="text-[10px] text-neutral-400">Duration</div>
                <div className="text-white mt-0.5">
                  {info.duration !== undefined && info.duration !== null
                    ? `${Number(info.duration).toFixed(1)}s`
                    : "—"}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DetailsModal;
