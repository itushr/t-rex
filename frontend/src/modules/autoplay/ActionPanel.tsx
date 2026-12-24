import { useState } from "react";
import { useNavigate } from "react-router";
import { ActionPanelButton } from "../../components/actionpanel/ActionPanleButton";
import { FlipDigit } from "../../components/FlipDigit";
import { Close } from "../../components/icons/Close";
import { Home } from "../../components/icons/Home";
import { NoSound } from "../../components/icons/NoSound";
import { Play } from "../../components/icons/Play";
import { Setting } from "../../components/icons/Setting";
import { Sound } from "../../components/icons/Sound";
import type { GameLifecycleStatus } from "../../components/modules/gameTypes";
import { AutoplayActionPanelLeft } from "./ActionPanelLeft";

interface AutoplayActionPanelProps {
  status: GameLifecycleStatus;
  score: number;
  speed: number;
  soundEnabled: boolean;
  isLoading: boolean;
  onTogglePlayPause: () => void;
  onCycleSpeed: () => void;
  onToggleConfig: () => void;
  onToggleSound: () => void;
}

function formatSpeed(speed: number): string {
  const rounded = Number(speed.toFixed(1));
  return `${rounded}X`;
}

export function AutoplayActionPanel({
  status, score, speed, soundEnabled, isLoading,
  onTogglePlayPause, onCycleSpeed, onToggleConfig, onToggleSound,
}: AutoplayActionPanelProps) {
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isPlaying = status === "playing";
  const speedText = formatSpeed(speed);

  const handleStart = () => {
    if (isLoading) return;
    setExpanded(true);
    if (!isPlaying) onTogglePlayPause();
  };

  const handlePlayPause = () => {
    if (isLoading) return;
    onTogglePlayPause();
  };

  const mainRadius = expanded
    ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]"
    : "rounded-[36px]";

  const speedDisplay = (
    <div
      className="font-pixel text-[21px] flex items-center tabular-nums"
      style={{ fontFamily: "'Press Start 2P', monospace" }}
    >
      {speedText.split("").map((char, index) => (
        <FlipDigit key={index} char={char} />
      ))}
    </div>
  );

  return (
    <div className={`bottom-10 w-full flex justify-center select-none z-20 ${hidden ? "hidden" : "fixed"}`}>
      <div className="flex justify-center bg-white rounded-[36px] p-px">
        {expanded && (
          <AutoplayActionPanelLeft isPlaying={isPlaying} score={score} onTogglePlayPause={handlePlayPause} />
        )}

        <div className="flex items-center">
          <div className={`bg-black text-white px-6 h-16 ${mainRadius} flex items-center gap-7.5`}>
            {!expanded && (
              <ActionPanelButton icon={<Play />} tooltip="Start gameplay" shortcut={["P"]} onClick={handleStart} />
            )}
            <ActionPanelButton icon={speedDisplay} tooltip="Playback speed" shortcut={["S"]} onClick={onCycleSpeed} />
            <ActionPanelButton icon={<Setting />} tooltip="Configuration" shortcut={["C"]} onClick={onToggleConfig} />
            <ActionPanelButton icon={soundEnabled ? <Sound size={34} /> : <NoSound size={34} />} tooltip={soundEnabled ? "Disable Sound" : "Enable Sound"} shortcut={["M"]} onClick={onToggleSound} />
            <ActionPanelButton icon={<Home />} tooltip="Return home" shortcut={["H"]} onClick={() => navigate("/")} />
          </div>
        </div>
      </div>

      <div className="flex items-center">
        <div className="bg-black text-white size-10 rounded-full ml-[1.5px] border border-white">
          <ActionPanelButton icon={<Close size={18} />} tooltip="Close panel" tooltipSide="right" shortcut={["X"]} onClick={() => setHidden((v) => !v)} />
        </div>
      </div>
    </div>
  );
}
