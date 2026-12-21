import { ActionPanelButton } from "../../components/actionpanel/ActionPanleButton";
import { FlipDigit } from "../../components/FlipDigit";
import { Pause } from "../../components/icons/Pause";
import { Play } from "../../components/icons/Play";

interface ActionPanelLeftProps {
  isPlaying: boolean;
  tries: number;
  onTogglePlayPause: () => void;
}

export function ActionPanelLeft({ isPlaying, tries, onTogglePlayPause }: ActionPanelLeftProps) {
  const formattedTries = String(Math.max(1, tries)).padStart(3, "0");

  return (
    <div className="flex items-center">
      <div className="bg-black text-white px-6 h-16 rounded-l-[36px] rounded-r-[6px] [corner-shape:round_bevel_bevel_round] flex items-center gap-7.5">
        <ActionPanelButton
          icon={isPlaying ? <Pause /> : <Play />}
          tooltip={isPlaying ? "Pause gameplay" : "Resume gameplay"}
          shortcut={["P"]}
          onClick={onTogglePlayPause}
        />

        <div
          className="font-pixel text-[21px] flex items-center tabular-nums"
          style={{ fontFamily: "'Press Start 2P', monospace" }}
        >
          {formattedTries.split("").map((char, index) => (
            <FlipDigit key={index} char={char} />
          ))}
        </div>
      </div>
    </div>
  );
}
