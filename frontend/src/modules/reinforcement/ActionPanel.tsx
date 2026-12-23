import { useState } from "react";
import { useNavigate } from "react-router";
import { ActionPanelButton } from "../../components/actionpanel/ActionPanleButton";
import { DiamondLoader } from "../../components/DiamondLoader";
import { Chip } from "../../components/icons/Chip";
import { Close } from "../../components/icons/Close";
import { Home } from "../../components/icons/Home";
import { Next } from "../../components/icons/Next";
import { NoReload } from "../../components/icons/NoReload";
import { NoSound } from "../../components/icons/NoSound";
import { Play } from "../../components/icons/Play";
import { Reload } from "../../components/icons/Reload";
import { Setting } from "../../components/icons/Setting";
import { Sound } from "../../components/icons/Sound";
import type { GameLifecycleStatus } from "../../components/modules/gameTypes";
import { ActionPanelLeft } from "./ActionPanelLeft";

interface ReinforcementActionPanelProps {
  status: GameLifecycleStatus;
  tries: number;
  repeat: boolean;
  soundEnabled: boolean;
  isLoading: boolean;
  isSaving: boolean;
  onTogglePlayPause: () => void;
  onToggleRepeat: () => void;
  onToggleSound: () => void;
  onToggleConfig: () => void;
  onToggleVisualizer: () => void;
  onSaveModel: () => void;
}

export function ReinforcementActionPanel({
  status,
  tries,
  repeat,
  soundEnabled,
  isLoading,
  isSaving,
  onTogglePlayPause,
  onToggleRepeat,
  onToggleSound,
  onToggleConfig,
  onToggleVisualizer,
  onSaveModel,
}: ReinforcementActionPanelProps) {
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isPlaying = status === "playing";
  const isBusy = isLoading || isSaving;

  const handleStart = () => {
    if (isBusy) return;
    setExpanded(true);
    if (!isPlaying) onTogglePlayPause();
  };

  const handlePlayPause = () => {
    if (isBusy) return;
    onTogglePlayPause();
  };

  const mainRadius = expanded
    ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]"
    : "rounded-[36px]";

  return (
    <div className={`bottom-10 w-full flex justify-center select-none z-20 ${hidden ? "hidden" : "fixed"}`}>
      <div className="flex justify-center bg-white rounded-[36px] p-px">
        {expanded && (
          <ActionPanelLeft isPlaying={isPlaying} tries={tries} onTogglePlayPause={handlePlayPause} />
        )}

        <div className="flex items-center">
          <div className={`bg-black text-white px-6 h-16 ${mainRadius} flex items-center gap-7.5`}>
            {!expanded && (
              <ActionPanelButton icon={<Play />} tooltip="Start gameplay" shortcut={["P"]} onClick={handleStart} />
            )}
            <ActionPanelButton icon={repeat ? <Reload /> : <NoReload />} tooltip="Auto retry" shortcut={["R"]} onClick={onToggleRepeat} />
            <ActionPanelButton icon={soundEnabled ? <Sound size={34} /> : <NoSound size={34} />} tooltip={soundEnabled ? "Disable Sound" : "Enable Sound"} shortcut={["M"]} onClick={onToggleSound} />
            <ActionPanelButton icon={<Setting />} tooltip="Configuration" shortcut={["C"]} onClick={onToggleConfig} />
            <ActionPanelButton icon={<Chip />} tooltip="Visualizer" shortcut={["V"]} onClick={onToggleVisualizer} />
            <ActionPanelButton icon={isSaving ? <DiamondLoader /> : <Next />} tooltip="Save model" shortcut={["S"]} onClick={isBusy ? undefined : onSaveModel} />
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
