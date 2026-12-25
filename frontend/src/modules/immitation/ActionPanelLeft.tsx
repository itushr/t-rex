import { ActionPanelButton } from "../../components/actionpanel/ActionPanleButton";
import { FlipDigit } from "../../components/FlipDigit";
import { Pause } from "../../components/icons/Pause";
import { Play } from "../../components/icons/Play";
import type { TimerData } from "../../hooks/useActionPanelTimer";

interface ActionPanelLeftProps {
  isRecordingPaused: boolean;
  timer: TimerData;
  onToggleRecord: () => void;
}

export function ActionPanelLeft({
  isRecordingPaused,
  timer,
  onToggleRecord,
}: ActionPanelLeftProps) {
  return (
    <div className="flex items-center">
      <div className="bg-black text-white px-6 h-16 rounded-l-[36px] rounded-r-[6px] [corner-shape:round_bevel_bevel_round] flex items-center gap-7.5">
        <ActionPanelButton
          icon={isRecordingPaused ? <Play /> : <Pause />}
          tooltip={isRecordingPaused ? "Resume recording" : "Pause recording"}
          shortcut={["R"]}
          onClick={onToggleRecord}
        />

        <div
          className="font-pixel text-[21px] flex items-center tabular-nums"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          <FlipDigit char={timer.mins[0] || "0"} />
          <FlipDigit char={timer.mins[1] || "0"} />
          <span>:</span>
          <FlipDigit char={timer.secs[0] || "0"} />
          <FlipDigit char={timer.secs[1] || "0"} />
          <span>:{timer.ms}</span>
        </div>
      </div>
    </div>
  );
}
