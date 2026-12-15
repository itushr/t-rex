import { apiUrl } from "../config/api";
import { authFetch } from "../services/guestAuth";

function extractFilename(contentDisposition: string | null, fallback: string): string {
  if (!contentDisposition) return fallback;
  const utfMatch = contentDisposition.match(/filename\*=UTF-8''([^;\s]+)/i);
  if (utfMatch?.[1]) return decodeURIComponent(utfMatch[1]);
  const stdMatch = contentDisposition.match(/filename="?([^";\n]+)"?/i);
  if (stdMatch?.[1]) return stdMatch[1];
  return fallback;
}

export async function downloadFromUrl(
  url: string,
  fallbackFilename: string,
  authenticated = true
): Promise<void> {
  const res = authenticated ? await authFetch(url) : await fetch(apiUrl(url));
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) msg = data.detail;
    } catch {
      // ignore non-json error response
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const filename = extractFilename(res.headers.get("Content-Disposition"), fallbackFilename);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
