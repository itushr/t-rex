import { Close } from "./icons/Close";
import { ActionPanelButton } from "./actionpanel/ActionPanleButton";
import { useEffect, useState } from "react";
import { Next } from "./icons/Next";
import { Play } from "./icons/Play";
import { Pause } from "./icons/Pause";
import { Reload } from "./icons/Reload";
import { Sound } from "./icons/Sound";
import { NoSound } from "./icons/NoSound";
import { Camera } from "./icons/Camera";
import { Home } from "./icons/Home";
import { DiamondLoader } from "./DiamondLoader";
import { FlipDigit } from "./FlipDigit";
import { useActionPanelTimer } from "../hooks/useActionPanelTimer";
import { useNavigate } from "react-router";
import type { GameStatus } from "../games/types";

interface ActionPanel3Props {
    gameStatus?: GameStatus;
    onTogglePlayPause?: () => void;
    soundEnabled?: boolean;
    onToggleSound?: () => void;
    isRecording?: boolean;
    isRecordingPaused?: boolean;
    onToggleRecord?: () => void;
    onVisualize?: () => void;
    isSaving?: boolean;
    isLoading?: boolean;
}

export default function ActionPanel3({
    gameStatus = "paused",
    onTogglePlayPause,
    soundEnabled = true,
    onToggleSound,
    isRecording = false,
    isRecordingPaused = false,
    onToggleRecord,
    onVisualize,
    isSaving = false,
    isLoading = false,
}: ActionPanel3Props) {
    const navigate = useNavigate();
    const [hide, setHide] = useState(false);
    const [expand, setExpand] = useState(false);
    const [hasStarted, setHasStarted] = useState(false);
    const timer = useActionPanelTimer(isRecording, isRecordingPaused);

    useEffect(() => {
        if (gameStatus === "playing") {
            setHasStarted(true);
        }
    }, [gameStatus]);

    const isPlaying = gameStatus === "playing";
    const isCrashed = gameStatus === "crashed";
    const playPauseIcon = isCrashed ? <Reload /> : isPlaying ? <Pause /> : <Play />;
    const playPauseTooltip = isCrashed
        ? "Restart gameplay"
        : !hasStarted && !isPlaying
            ? "Start gameplay"
            : isPlaying
                ? "Pause gameplay"
                : "Resume gameplay";

    const handlePlayPause = () => {
        if (isLoading) return;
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
                    }

                    <div className="flex items-center">
                        <div className={`bg-black text-white px-6 h-16 ${expand ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]" : "rounded-[36px]"} flex items-center gap-7.5`}>
                            {!expand &&
                                <ActionPanelButton
                                    icon={<Camera />}
                                    tooltip="Start recording"
                                    shortcut={["R"]}
                                    onClick={() => {
                                        setExpand(true);
                                        if (!isRecording) onToggleRecord?.();
                                    }}
                                />
                            }

                            <ActionPanelButton
                                icon={isLoading ? <DiamondLoader /> : playPauseIcon}
                                tooltip={isLoading ? "Model loading..." : playPauseTooltip}
                                shortcut={["P"]}
                                onClick={isLoading ? undefined : handlePlayPause}
                            />

                            <ActionPanelButton
                                icon={soundEnabled ? <Sound size={34} /> : <NoSound size={34} />}
                                tooltip={soundEnabled ? "Disable Sound" : "Enable Sound"}
                                shortcut={["M"]}
                                onClick={onToggleSound}
                            />

                            <ActionPanelButton
                                icon={isSaving ? <DiamondLoader /> : <Next />}
                                tooltip={isSaving ? "Saving recording..." : "Visualizer"}
                                shortcut={["V"]}
                                onClick={isSaving ? undefined : onVisualize}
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
        </>
    );
}