import { ActionPanelButton } from "../../components/actionpanel/ActionPanleButton";
import { FlipDigit } from "../../components/FlipDigit";
import { Pause } from "../../components/icons/Pause";
import { Play } from "../../components/icons/Play";

interface AutoplayActionPanelLeftProps {
  isPlaying: boolean;
  speed: number;
  autoSpeed: boolean;
  onTogglePlayPause: () => void;
  onToggleAutoSpeed: () => void;
}

function formatSpeedLabel(speed: number, autoSpeed: boolean): string {
  if (autoSpeed) return "auto";
  return `${Number(speed.toFixed(1))}x`;
}

export function AutoplayActionPanelLeft({
  isPlaying,
  speed,
  autoSpeed,
  onTogglePlayPause,
  onToggleAutoSpeed,
}: AutoplayActionPanelLeftProps) {
  const speedText = formatSpeedLabel(speed, autoSpeed);

  const speedDisplay = (
    <div
      className="font-pixel text-[21px] flex items-center tabular-nums lowercase"
      style={{ fontFamily: "'Press Start 2P', monospace" }}
    >
      {speedText.split("").map((char, index) => (
        <FlipDigit key={index} char={char} />
      ))}
    </div>
  );

  return (
    <div className="flex items-center">
      <div className="bg-black text-white px-6 h-16 rounded-l-[36px] rounded-r-[6px] [corner-shape:round_bevel_bevel_round] flex items-center gap-7.5">
        <ActionPanelButton
          icon={isPlaying ? <Pause /> : <Play />}
          tooltip={isPlaying ? "Pause gameplay" : "Resume gameplay"}
          shortcut={["P"]}
          onClick={onTogglePlayPause}
        />

        <ActionPanelButton
          icon={speedDisplay}
          tooltip={autoSpeed ? "Switch to fixed speed" : "Switch to auto (max CPU)"}
          shortcut={["S"]}
          onClick={onToggleAutoSpeed}
        />
      </div>
    </div>
  );
}
