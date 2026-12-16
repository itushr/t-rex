export interface GameplayCsvSummary {
  csv: string;
  columns: string[];
  features: string[];
  actions: string[];
}

function escapeCsvCell(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "number" && !Number.isFinite(value)) return "";
  const str = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Serializes gameplay sample objects to RFC-4180 CSV and summarizes columns/features/actions. */
export function serializeSamplesToCsv(samples: Record<string, unknown>[]): GameplayCsvSummary {
  const columnSet = new Set<string>();
  for (const row of samples) {
    for (const key of Object.keys(row)) {
      columnSet.add(key);
    }
  }
  const columns = Array.from(columnSet);
  const features = columns.filter((col) => col !== "action");

  const actionSet = new Set<string>();
  const lines = [columns.map(escapeCsvCell).join(",")];

  for (const row of samples) {
    const rawAction = row.action;
    if (rawAction !== undefined && rawAction !== null) {
      const normalized = String(rawAction).trim().toLowerCase();
      if (normalized.length > 0) {
        actionSet.add(normalized);
      }
    }
    lines.push(columns.map((col) => escapeCsvCell(row[col])).join(","));
  }

  return {
    csv: `${lines.join("\n")}\n`,
    columns,
    features,
    actions: Array.from(actionSet).sort(),
  };
}
