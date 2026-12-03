import { X, HardDrive, Lock, Gamepad2, Clock4, Cpu, Database, Film } from "lucide-react";
import { getGameDefinition } from "../../constants/games";
import { timeAgo } from "../../utils/time";

export interface DetailsModalProps {
  item: any | null;
  isLocal?: boolean;
  onClose: () => void;
}

export function DetailsModal({ item, isLocal = false, onClose }: DetailsModalProps) {
  if (!item) return null;

  const def = getGameDefinition(item.game_id || "");
  const kind = item.kind as "model" | "gameplay" | "playback";
  const ts = item.timestamp || item.created_at || item.modified;
  const createdFormatted = ts ? new Date(Number(ts) * 1000).toLocaleString() : "—";
  const srLabel = item.sr_no ? `#${item.sr_no}` : item.name;
  const title =
    item.display_name ||
    (kind === "model"
      ? item.sr_no
        ? `Model #${item.sr_no}`
        : item.name
      : kind === "gameplay"
        ? item.sr_no
          ? `Gameplay #${item.sr_no}`
          : item.name
        : item.sr_no
          ? `Autoplay #${item.sr_no}`
          : item.filename || item.name);

  const KindIcon = kind === "model" ? Cpu : kind === "gameplay" ? Database : Film;
  const isRL = item.model_type === "q_table" || item.model_type === "dqn";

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
                <span>{def?.name || item.game_id || "Game"}</span>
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
              <div className="text-[10px] text-neutral-400">Identifier</div>
              <div className="text-white mt-0.5 truncate">{srLabel}</div>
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
                    {String(item.model_type || "unknown").replace(/_/g, " ")}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400">{isRL ? "Episodes" : "Accuracy"}</div>
                  <div className="text-emerald-400 font-semibold mt-0.5">
                    {item.accuracy !== undefined && item.accuracy !== null
                      ? isRL
                        ? `${Math.round(Number(item.accuracy))} tries`
                        : `${Number(item.accuracy).toFixed(2)}%`
                      : "—"}
                  </div>
                </div>
              </div>

              {Array.isArray(item.actions) && item.actions.length > 0 && (
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400 mb-1.5">Actions ({item.actions.length})</div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.actions.map((act: string) => (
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

              {Array.isArray(item.features) && item.features.length > 0 && (
                <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                  <div className="text-[10px] text-neutral-400 mb-1.5">Features ({item.features.length})</div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {item.features.map((feat: string) => (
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
                {item.samples_count ?? "—"} frames
              </div>
            </div>
          )}

          {kind === "playback" && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                <div className="text-[10px] text-neutral-400">Model</div>
                <div className="text-white mt-0.5 truncate">{item.model_name || "—"}</div>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                <div className="text-[10px] text-neutral-400">Steps</div>
                <div className="text-white mt-0.5">{item.total_steps ?? "—"}</div>
              </div>
              <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800">
                <div className="text-[10px] text-neutral-400">Duration</div>
                <div className="text-white mt-0.5">
                  {item.duration !== undefined && item.duration !== null
                    ? `${Number(item.duration).toFixed(1)}s`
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
