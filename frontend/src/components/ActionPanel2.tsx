import { Close } from "./icons/Close";
import { ActionPanelButton } from "./actionpanel/ActionPanleButton";
import { useState } from "react";
import { Next } from "./icons/Next";
import { Chip } from "./icons/Chip";
import { Setting } from "./icons/Setting";
import { Reload } from "./icons/Reload";
import { Play } from "./icons/Play";
import { Pause } from "./icons/Pause";
import { RLConfigModal } from "./actionpanel/RLConfigModal";
import type { GameStatus } from "../games/types";
import type { RLConfig } from "@/types/rl";
import { NoReload } from "./icons/NoReload";
import { Sound } from "./icons/Sound";
import { NoSound } from "./icons/NoSound";
import { DiamondLoader } from "./DiamondLoader";
import { FlipDigit } from "./FlipDigit";
import { Home } from "./icons/Home";
import { useNavigate } from "react-router";

interface ActionPanel2Props {
    gameStatus?: GameStatus;
    onTogglePlayPause?: () => void;
    tries?: number;
    repeat?: boolean;
    onToggleRepeat?: () => void;
    soundEnabled?: boolean;
    onToggleSound?: () => void;
    rlConfig?: RLConfig;
    onSaveRLConfig?: (cfg: RLConfig) => void;
    gameId?: string;
    selectedModel?: string;
    onSelectModel?: (model: string) => void;
    onVisualize?: () => void;
    onSaveModel?: () => void;
    isSaving?: boolean;
    isLoading?: boolean;
}

export default function ActionPanel2({
    gameStatus = "paused",
    onTogglePlayPause,
    tries = 1,
    repeat = true,
    onToggleRepeat,
    soundEnabled = true,
    onToggleSound,
    rlConfig,
    onSaveRLConfig,
    gameId,
    selectedModel,
    onSelectModel,
    onVisualize,
    onSaveModel,
    isSaving = false,
    isLoading = false,
}: ActionPanel2Props) {
    const navigate = useNavigate();
    const [hide, setHide] = useState(false);
    const [expand, setExpand] = useState(false);
    const [isConfigOpen, setIsConfigOpen] = useState(false);
    const isPlaying = gameStatus === "playing";
    const formattedTries = String(Math.max(1, tries)).padStart(3, "0");

    const handleStartGameplay = () => {
        if (isLoading || isSaving) return;
        setExpand(true);
        if (!isPlaying) onTogglePlayPause?.();
    };

    const handleTogglePlayPause = () => {
        if (isLoading || isSaving) return;
        onTogglePlayPause?.();
    };

    return (
        <>
            <div className={`bottom-10 w-full flex justify-center select-none ${hide ? "hidden" : "fixed"}`}>
                <div className="flex justify-center bg-white rounded-[36px] p-px">
                    {expand &&
                        <div className="flex items-center">
                            <div className="bg-black text-white px-6 h-16 rounded-l-[36px] rounded-r-[6px] [corner-shape:round_bevel_bevel_round] flex items-center gap-7.5">
                                <ActionPanelButton
                                    icon={isPlaying ? <Pause /> : <Play />}
                                    tooltip={isPlaying ? "Pause gameplay" : "Resume gameplay"}
                                    shortcut={["P"]}
                                    onClick={handleTogglePlayPause}
                                />

                                <div
                                    className="font-pixel text-[21px] flex items-center tabular-nums"
                                    style={{ fontFamily: "'Press Start 2P', monospace" }}
                                >
                                    {formattedTries.split("").map((c, i) => (
                                        <FlipDigit key={i} char={c} />
                                    ))}
                                </div>
                            </div>
                        </div>
                    }

                    <div className="flex items-center">
                        <div className={`bg-black text-white px-6 h-16 ${expand ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]" : "rounded-[36px]"} flex items-center gap-7.5`}>
                            {!expand &&
                                <ActionPanelButton
                                    icon={<Play />}
                                    tooltip="Start gameplay"
                                    shortcut={["P"]}
                                    onClick={handleStartGameplay}
                                />
                            }

                            <ActionPanelButton
                                icon={repeat ? <Reload /> : <NoReload />}
                                tooltip="Auto retry"
                                shortcut={["R"]}
                                onClick={onToggleRepeat}
                            />

                            <ActionPanelButton
                                icon={soundEnabled ? <Sound size={34} /> : <NoSound size={34} />}
                                tooltip={soundEnabled ? "Disable Sound" : "Enable Sound"}
                                shortcut={["M"]}
                                onClick={onToggleSound}
                            />

                            <ActionPanelButton
                                icon={<Setting />}
                                tooltip="Configuration"
                                shortcut={["C"]}
                                onClick={() => setIsConfigOpen((v) => !v)}
                            />

                            <ActionPanelButton
                                icon={<Chip />}
                                tooltip="Visualizer"
                                shortcut={["V"]}
                                onClick={onVisualize}
                            />

                            <ActionPanelButton
                                icon={isSaving ? <DiamondLoader /> : <Next />}
                                tooltip="Save model"
                                shortcut={["S"]}
                                onClick={isSaving ? undefined : onSaveModel}
                            />

                            <ActionPanelButton
                                icon={<Home />}
                                tooltip="Return home"
                                shortcut={["H"]}
                                onClick={() => navigate("/")}
                            />
                        </div>
                    </div>
                </div>

                <div className="flex items-center">
                    <div className="bg-black text-white size-10 rounded-full ml-[1.5px] border border-white">
                        <ActionPanelButton
                            icon={<Close size={18} />}
                            onClick={() => { setHide(!hide) }}
                            tooltip="Close panel"
                            tooltipSide="right"
                            shortcut={["X"]}
                        />
                    </div>
                </div>
            </div>
            {rlConfig && onSaveRLConfig && (
                <RLConfigModal
                    isOpen={isConfigOpen}
                    onClose={() => setIsConfigOpen(false)}
                    config={rlConfig}
                    onSave={onSaveRLConfig}
                    gameId={gameId}
                    modelId={selectedModel}
                    onSelectModel={onSelectModel}
                />
            )}
        </>
    );
}