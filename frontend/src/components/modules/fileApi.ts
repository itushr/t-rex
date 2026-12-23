import { authFetch } from "../../services/guestAuth";

export interface DashboardFileResponse {
  id: string;
  user_id: string;
  display_name: string;
  list: boolean;
  game: string;
  type: "dataset" | "model";
  config: Record<string, unknown>;
  key: string;
  timestamp: string;
  url: string;
  expires_in: number;
}

export async function fetchDashboardFile(id: string): Promise<DashboardFileResponse> {
  const res = await authFetch("/api/file/fetch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `Failed to fetch file (${res.status})`);
  }
  return data as DashboardFileResponse;
}
