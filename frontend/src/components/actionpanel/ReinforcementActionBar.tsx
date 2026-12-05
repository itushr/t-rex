import { CpuAi, Loader2, Pause, Play, Repeat2, SkipForward, Volume2, VolumeX } from "lucide-react";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { TriesCounter } from "./TriesCounter";
import type { GameStatus } from "../../games/types";

export interface ReinforcementActionBarProps {
  gameStatus: GameStatus;
  soundEnabled: boolean;
  soundDisabled?: boolean;
  tries?: number;
  repeat?: boolean;
  onPlayToggle: () => void;
  onToggleSound?: () => void;
  onToggleRepeat?: () => void;
  onVisualize?: () => void;
  onForward?: () => void;
  isLoading?: boolean;
  isForwardLoading?: boolean;
}

export function ReinforcementActionBar({
  gameStatus,
  soundEnabled,
  soundDisabled,
  tries = 1,
  repeat = true,
  onPlayToggle,
  onToggleSound,
  onToggleRepeat,
  onVisualize,
  onForward,
  isLoading = false,
  isForwardLoading = false,
}: ReinforcementActionBarProps) {
  const isCrashed = gameStatus === "crashed",
    isPlaying = gameStatus === "playing";
  return (
    <div className="flex gap-5 items-center pr-7">
      <TriesCounter tries={tries} isLoading={isLoading} />
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            disabled={isLoading}
            onClick={isLoading ? undefined : onPlayToggle}
            className={`p-0 m-0 bg-transparent text-white flex items-center ${
              isLoading ? "opacity-30 cursor-not-allowed" : "cursor-pointer hover:opacity-80"
            }`}
          >
            {isCrashed || !isPlaying ? (
              <Play strokeWidth={1.5} fill="white" className="size-7" />
            ) : (
              <Pause strokeWidth={1.5} fill="white" className="size-7" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">
          {isLoading ? "Game Loading..." : isCrashed ? "Restart" : isPlaying ? "Pause" : "Play"}{" "}
          <Kbd>P</Kbd>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            disabled={soundDisabled}
            onClick={soundDisabled ? undefined : onToggleSound}
            className={`p-0 m-0 bg-transparent text-white flex items-center ${
              soundDisabled ? "opacity-30 cursor-not-allowed" : "cursor-pointer hover:opacity-80"
            }`}
          >
            {soundEnabled && !soundDisabled ? (
              <Volume2 strokeWidth={1.5} fill="white" className="size-8" />
            ) : (
              <VolumeX strokeWidth={1.5} fill="white" className="size-8" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">
          {soundDisabled ? "Sound not available" : soundEnabled ? "Mute" : "Unmute"} <Kbd>M</Kbd>
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onToggleRepeat}
            className={`cursor-pointer transition-colors p-0 m-0 bg-transparent flex items-center ${
              repeat ? "text-white opacity-100" : "text-neutral-500 opacity-40 hover:opacity-75"
            }`}
          >
            <Repeat2 strokeWidth={2} className="size-8" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">Auto Retry: {repeat ? "ON" : "OFF"}</TooltipContent>
      </Tooltip>
      {onVisualize && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onVisualize}
              className="cursor-pointer hover:opacity-80 p-0 m-0 bg-transparent text-white flex items-center"
            >
              <CpuAi strokeWidth={1.5} className="size-7" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            Inspect Policy <Kbd>V</Kbd>
          </TooltipContent>
        </Tooltip>
      )}
      {onForward && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={isForwardLoading}
              aria-busy={isForwardLoading}
              aria-label={isForwardLoading ? "Saving Model" : "Save Model"}
              onClick={isForwardLoading ? undefined : onForward}
              className={`p-0 m-0 bg-transparent text-white flex items-center ${
                isForwardLoading ? "opacity-75 cursor-wait" : "cursor-pointer hover:opacity-80"
              }`}
            >
              {isForwardLoading ? (
                <Loader2 strokeWidth={2} className="size-7 animate-spin" />
              ) : (
                <SkipForward strokeWidth={1.5} fill="white" className="size-7" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            {isForwardLoading ? (
              "Saving Model..."
            ) : (
              <>
                Save Model <Kbd>F</Kbd>
              </>
            )}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
export default ReinforcementActionBar;
