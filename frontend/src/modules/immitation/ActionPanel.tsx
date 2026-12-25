import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ActionPanelButton } from "../../components/actionpanel/ActionPanleButton";
import { Camera } from "../../components/icons/Camera";
import { Close } from "../../components/icons/Close";
import { Home } from "../../components/icons/Home";
import { Next } from "../../components/icons/Next";
import { Pause } from "../../components/icons/Pause";
import { Play } from "../../components/icons/Play";
import { Reload } from "../../components/icons/Reload";
import { Setting } from "../../components/icons/Setting";
import type { GameLifecycleStatus } from "../../components/modules/gameTypes";
import { useActionPanelTimer } from "../../hooks/useActionPanelTimer";
import { ActionPanelLeft } from "./ActionPanelLeft";

interface ImmitationActionPanelProps {
  status: GameLifecycleStatus;
  isLoading: boolean;
  isRecording: boolean;
  isRecordingPaused: boolean;
  onToggleRecord: () => void;
  onTogglePlayPause: () => void;
  onToggleConfig: () => void;
  onForward?: () => void;
}

export function ImmitationActionPanel({
  status,
  isLoading,
  isRecording,
  isRecordingPaused,
  onToggleRecord,
  onTogglePlayPause,
  onToggleConfig,
  onForward,
}: ImmitationActionPanelProps) {
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const timer = useActionPanelTimer(isRecording, isRecordingPaused);

  useEffect(() => {
    if (status === "playing") setHasStarted(true);
  }, [status]);

  const isPlaying = status === "playing";
  const isGameOver = status === "game_over";
  const playPauseIcon = isGameOver ? <Reload /> : isPlaying ? <Pause /> : <Play />;
  const playPauseTooltip = isGameOver
    ? "Restart gameplay"
    : !hasStarted && !isPlaying
      ? "Start gameplay"
      : isPlaying
        ? "Pause gameplay"
        : "Resume gameplay";

  const handleStartRecord = () => {
    if (isLoading) return;
    setExpanded(true);
    if (!isRecording) onToggleRecord();
  };

  const handlePlayPause = () => {
    if (isLoading) return;
    onTogglePlayPause();
  };

  const mainRadius = expanded
    ? "rounded-r-[36px] rounded-l-[6px] [corner-shape:bevel_round_round_bevel]"
    : "rounded-[36px]";

  return (
    <div className={`bottom-10 w-full flex justify-center select-none z-20 ${hidden ? "hidden" : "fixed"}`}>
      <div className="flex justify-center bg-white rounded-[36px] p-px">
        {expanded && (
          <ActionPanelLeft
            isRecordingPaused={isRecordingPaused}
            timer={timer}
            onToggleRecord={onToggleRecord}
          />
        )}

        <div className="flex items-center">
          <div className={`bg-black text-white px-6 h-16 ${mainRadius} flex items-center gap-7.5`}>
            {!expanded && (
              <ActionPanelButton
                icon={<Camera />}
                tooltip="Start recording"
                shortcut={["R"]}
                onClick={handleStartRecord}
              />
            )}

            <ActionPanelButton
              icon={playPauseIcon}
              tooltip={playPauseTooltip}
              shortcut={["P"]}
              onClick={handlePlayPause}
            />

            <ActionPanelButton
              icon={<Setting />}
              tooltip="Configuration"
              shortcut={["C"]}
              onClick={onToggleConfig}
            />

            <ActionPanelButton
              icon={<Next />}
              tooltip="Next"
              shortcut={["T"]}
              onClick={onForward}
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
            tooltip="Close panel"
            tooltipSide="right"
            shortcut={["X"]}
            onClick={() => setHidden((v) => !v)}
          />
        </div>
      </div>
    </div>
  );
}
