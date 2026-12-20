import { useEffect, useRef, useState } from "react";
import type { GameStatus } from "../games/types";
import { savePrivatePlayback } from "../services/privateApi";
import { useDashboardStore } from "../stores/dashboardStore";
import { useNavigate } from "react-router";

export function useAutoplayPlaybackRecorder(
  gameStatus: GameStatus, autoplay: any, modelName = "local", isPrivate = false
) {
  const navigate = useNavigate();
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const stepsRef = useRef<any[]>([]);

  useEffect(() => {
    if (!autoplay) return;
    autoplay.onStep = (step: any) => {
      if (isRecording && !isRecordingPaused) stepsRef.current.push(step);
    };
  }, [autoplay, isRecording, isRecordingPaused]);

  useEffect(() => {
    if (isRecording) {
      if (gameStatus === "paused" || gameStatus === "crashed") setIsRecordingPaused(true);
      else if (gameStatus === "playing") setIsRecordingPaused(false);
    }
  }, [gameStatus, isRecording]);

  const toggleRecord = () => {
    if (!isRecording) {
      stepsRef.current = []; setIsRecording(true); setIsRecordingPaused(false);
    } else if (!isRecordingPaused) {
      setIsRecordingPaused(true);
    } else {
      setIsRecordingPaused(false);
    }
  };

  const visualizePlayback = async () => {
    if (isSaving) return;
    const steps = stepsRef.current;
    setIsRecording(false);
    setIsRecordingPaused(false);
    if (!steps.length) return;
    setIsSaving(true);
    try {
      if (isPrivate) {
        const res = await savePrivatePlayback(modelName, steps);
        useDashboardStore.getState().invalidate();
        const playbackId = res.id || res.name;
        navigate(`/visualize/playback/private/${playbackId}`);
      } else {
        navigate("/visualize/playback/local");
      }
    } catch (err) {
      console.error("Failed to save playback:", err);
    } finally {
      setIsSaving(false);
    }
  };

  return { isRecording, isRecordingPaused, isSaving, toggleRecord, visualizePlayback };
}
