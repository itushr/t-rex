export interface GameplayCsvSummary {
  csv: string;
  columns: string[];
  features: string[];
  actions: string[];
}

export interface DatasetCsvSummary {
  csv: string;
  columns: string[];
  features: string[];
  samplesCount: number;
}

export class InvalidDatasetCsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDatasetCsvError";
  }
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

function parseCsvRecords(rawCsv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i++) {
    const ch = rawCsv[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (rawCsv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new InvalidDatasetCsvError("Malformed CSV: unterminated quoted field");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

/** Validates a pre-built dataset CSV and extracts header features and row count. */
export function summarizeDatasetCsv(rawCsv: string): DatasetCsvSummary {
  const normalizedCsv = rawCsv.trim();
  if (!normalizedCsv) {
    throw new InvalidDatasetCsvError("Dataset CSV cannot be empty");
  }

  const rows = parseCsvRecords(normalizedCsv);
  if (rows.length < 2) {
    throw new InvalidDatasetCsvError("Dataset CSV must include a header and at least one row");
  }

  const columns = rows[0]!.map((col) => col.trim()).filter((col) => col.length > 0);
  if (columns.length === 0) {
    throw new InvalidDatasetCsvError("Dataset CSV header contains no columns");
  }

  const features = columns.filter((col) => col !== "action");
  if (features.length === 0) {
    throw new InvalidDatasetCsvError("Dataset CSV must contain at least one feature column");
  }

  return {
    csv: `${normalizedCsv}\n`,
    columns,
    features,
    samplesCount: rows.length - 1,
  };
}

/** Serializes sample objects to RFC-4180 CSV and summarizes columns/features/actions. */
export function serializeSamplesToCsv(
  samples: Record<string, unknown>[],
  selectedFeatures?: string[]
): GameplayCsvSummary {
  let columns: string[];
  if (selectedFeatures && selectedFeatures.length > 0) {
    const colSet = new Set<string>(selectedFeatures);
    if (samples.some((row) => "action" in row)) {
      colSet.add("action");
    }
    columns = Array.from(colSet);
  } else {
    const colSet = new Set<string>();
    for (const row of samples) {
      for (const key of Object.keys(row)) {
        colSet.add(key);
      }
    }
    columns = Array.from(colSet);
  }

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
