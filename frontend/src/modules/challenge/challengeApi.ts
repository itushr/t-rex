import { apiUrl } from "@/config/api";
import type { ChallengeData } from "./types";

interface ChallengeApiResponse {
  challenge_data?: ChallengeData;
  detail?: string;
}

export async function fetchChallengeById(
  id: string,
  signal?: AbortSignal
): Promise<ChallengeData> {
  const cleanId = id.trim();
  if (!cleanId) {
    throw new Error("Challenge ID is required");
  }

  const res = await fetch(
    apiUrl(`/api/challenges/${encodeURIComponent(cleanId)}`),
    {
      method: "GET",
      credentials: "include",
      signal,
    }
  );

  let payload: ChallengeApiResponse | null = null;
  try {
    payload = (await res.json()) as ChallengeApiResponse;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const detail =
      payload && typeof payload.detail === "string" && payload.detail.trim()
        ? payload.detail
        : res.status === 404
          ? "Challenge not found"
          : `Failed to load challenge (${res.status})`;
    throw new Error(detail);
  }

  const challenge =
    payload && payload.challenge_data
      ? payload.challenge_data
      : (payload as unknown as ChallengeData | null);

  if (!challenge || typeof challenge !== "object" || !challenge._id) {
    throw new Error("Invalid challenge response from server");
  }

  return challenge;
}
