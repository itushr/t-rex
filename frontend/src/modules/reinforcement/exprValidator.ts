const BUILTIN_FUNCS = new Set(["min", "max", "abs", "floor", "ceil", "round"]);
const TWO_OPS = new Set(["==", "!=", "<=", ">=", "&&", "||"]);
const PUNCT: Record<string, "lparen" | "rparen" | "comma" | "q" | "colon"> = {
  "(": "lparen", ")": "rparen", ",": "comma", "?": "q", ":": "colon",
};

type Tok = { kind: "num" | "bool" | "str" | "ident" | "op" | "lparen" | "rparen" | "comma" | "q" | "colon"; val: string };

function tokenize(src: string): { tokens?: Tok[]; error?: string } {
  const tokens: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    const two = src.slice(i, i + 2);
    if (TWO_OPS.has(two)) { tokens.push({ kind: "op", val: two }); i += 2; continue; }
    if ("+-*/%<>!".includes(ch)) { tokens.push({ kind: "op", val: ch }); i++; continue; }
    if (PUNCT[ch]) { tokens.push({ kind: PUNCT[ch], val: ch }); i++; continue; }
    if (ch === "'" || ch === '"') {
      const q = ch; i++; let str = "";
      while (i < src.length && src[i] !== q) str += src[i++];
      if (i >= src.length) return { error: "Unclosed string literal" };
      i++; tokens.push({ kind: "str", val: str }); continue;
    }
    if (/\d/.test(ch) || (ch === "." && /\d/.test(src[i + 1] ?? ""))) {
      let num = "";
      while (i < src.length && /[\d.]/.test(src[i])) num += src[i++];
      if (!Number.isFinite(Number(num))) return { error: `Invalid number '${num}'` };
      tokens.push({ kind: "num", val: num }); continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = "";
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) id += src[i++];
      tokens.push({ kind: id === "true" || id === "false" ? "bool" : "ident", val: id }); continue;
    }
    return { error: `Unexpected character '${ch}'` };
  }
  return { tokens };
}

export function validateExpression(src: string, knownVars?: ReadonlySet<string>): string | null {
  const trimmed = src.trim();
  if (!trimmed) return "Expression cannot be empty";
  const { tokens, error } = tokenize(trimmed);
  if (error || !tokens || tokens.length === 0) return error ?? "Expression cannot be empty";

  let pos = 0;
  const eat = (kind: Tok["kind"], val?: string) => {
    const t = tokens[pos];
    if (t && t.kind === kind && (val === undefined || t.val === val)) { pos++; return true; }
    return false;
  };
  const bin = (next: () => string | null, ops: string[]): string | null => {
    const e = next(); if (e) return e;
    while (tokens[pos]?.kind === "op" && ops.includes(tokens[pos].val)) {
      pos++; const r = next(); if (r) return r;
    }
    return null;
  };
  const ternary = (): string | null => {
    const e = or(); if (e) return e;
    if (!eat("q")) return null;
    const t = ternary(); if (t) return t;
    return eat("colon") ? ternary() : "Expected ':' in ternary";
  };
  const or = () => bin(and, ["||"]);
  const and = () => bin(eq, ["&&"]);
  const eq = () => bin(cmp, ["==", "!="]);
  const cmp = () => bin(add, ["<", "<=", ">", ">="]);
  const add = () => bin(mul, ["+", "-"]);
  const mul = () => bin(unary, ["*", "/", "%"]);
  const unary = (): string | null => {
    if (eat("op", "-") || eat("op", "!")) return unary();
    const t = tokens[pos++];
    if (!t) return "Unexpected end of expression";
    if (t.kind === "num" || t.kind === "bool" || t.kind === "str") return null;
    if (t.kind === "ident") {
      if (eat("lparen")) {
        if (!BUILTIN_FUNCS.has(t.val)) return `Unknown function '${t.val}'`;
        if (!eat("rparen")) {
          while (true) {
            const a = ternary(); if (a) return a;
            if (eat("rparen")) break;
            if (!eat("comma")) return "Expected ',' or ')'";
          }
        }
        return null;
      }
      if (knownVars !== undefined && !knownVars.has(t.val)) {
        return `Observation or variable '${t.val}' is not allowed`;
      }
      return null;
    }
    if (t.kind === "lparen") { const inner = ternary(); return inner ?? (eat("rparen") ? null : "Missing ')'"); }
    return `Unexpected token '${t.val}'`;
  };

  const err = ternary();
  return err ?? (pos < tokens.length ? `Unexpected token '${tokens[pos].val}'` : null);
}
