import { Pause, Play, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { StopwatchTimer } from "../StopwatchTimer";
import type { TimerData } from "../../hooks/useActionPanelTimer";
import type { GameStatus } from "../../game/useGameRunnerControls";

export interface ImitationActionBarProps {
  timer: TimerData; isRecording?: boolean; isRecordingPaused?: boolean;
  gameStatus: GameStatus; soundEnabled: boolean; soundDisabled?: boolean;
  trainDisabled?: boolean; onPlayToggle: () => void;
  onToggleSound?: () => void; onForward?: () => void;
  isLoading?: boolean;
}

export function ImitationActionBar({
  timer, isRecording, isRecordingPaused, gameStatus, soundEnabled,
  soundDisabled, trainDisabled, onPlayToggle, onToggleSound, onForward,
  isLoading = false,
}: ImitationActionBarProps) {
  const isCrashed = gameStatus === "crashed", isPlaying = gameStatus === "playing";
  return (
    <div className="flex gap-5 items-center pr-7">
      <StopwatchTimer mins={timer.mins} secs={timer.secs} ms={timer.ms} isRecording={isRecording} isRecordingPaused={isRecordingPaused} isLoading={isLoading} />
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" disabled={isLoading} onClick={isLoading ? undefined : onPlayToggle} className={`p-0 m-0 bg-transparent text-white flex items-center ${isLoading ? "opacity-30 cursor-not-allowed" : "cursor-pointer hover:opacity-80"}`}>
            {isCrashed || !isPlaying ? <Play strokeWidth={1.5} fill="white" className="size-7" /> : <Pause strokeWidth={1.5} fill="white" className="size-7" />}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">{isLoading ? "Game Loading..." : isCrashed ? "Restart" : isPlaying ? "Pause" : "Play"} <Kbd>P</Kbd></TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" disabled={soundDisabled} onClick={soundDisabled ? undefined : onToggleSound} className={`p-0 m-0 bg-transparent text-white flex items-center ${soundDisabled ? "opacity-30 cursor-not-allowed" : "cursor-pointer hover:opacity-80"}`}>
            {soundEnabled && !soundDisabled ? <Volume2 strokeWidth={1.5} fill="white" className="size-8" /> : <VolumeX strokeWidth={1.5} fill="white" className="size-8" />}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">{soundDisabled ? "Sound not available" : soundEnabled ? "Mute" : "Unmute"} <Kbd>M</Kbd></TooltipContent>
      </Tooltip>
      {onForward && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" disabled={trainDisabled} onClick={trainDisabled ? undefined : onForward} className={`p-0 m-0 bg-transparent text-white flex items-center ${trainDisabled ? "opacity-30 cursor-not-allowed" : "cursor-pointer hover:opacity-80"}`}>
              <SkipForward strokeWidth={1.5} fill="white" className="size-7" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">{trainDisabled ? "Train not ready" : "Train Model"} <Kbd>F</Kbd></TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
export default ImitationActionBar;
