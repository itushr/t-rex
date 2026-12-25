import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export type ChipIconKind = "ts" | "tsx" | "web" | "file";

export interface ThinkingChip {
  label: string;
  href?: string;
  icon?: ChipIconKind;
}

export interface ThinkingRow {
  id: string;
  lane: 0 | 1;
  node?: "search" | "dot" | "fork" | "merge";
  active: string;
  done: string;
  ms: number;
  pause?: number;
  count?: number;
  dead?: boolean;
  from?: string;
  into?: string;
  chips?: ThinkingChip[];
  more?: ThinkingChip[];
}

export interface ThinkingProps {
  /** Rows of the thinking timeline. Defaults to the routing/auth investigation. */
  rows?: ThinkingRow[];
  /** Elapsed time in ms. Controls the visible state (useful for previews & tests). */
  t?: number;
  /** Total timeline length in ms. */
  total?: number;
  /** Delay before the first row starts. */
  startDelayMs?: number;
  doneLabel?: string;
  doneNote?: string;
  doneVerb?: string;
  defaultExpanded?: boolean;
  /** When true the header narrates the active step instead of "Thinking". */
  liveHead?: boolean;
  className?: string;
  style?: CSSProperties;
}

export interface ThinkingStateProps
  extends Omit<ThinkingProps, "t"> {
  /** Loop the animation after it finishes. */
  demo?: boolean;
  loopPauseMs?: number;
  onRestart?: () => void;
}

/* -------------------------------------------------------------------------- */
/*  Default timeline                                                          */
/* -------------------------------------------------------------------------- */

export const THINKING_ROWS: ThinkingRow[] = [
  {
    id: "search",
    lane: 0,
    node: "search",
    active: "Searching the codebase",
    done: "Searched the codebase",
    ms: 1300,
    chips: [
      { label: "router.ts", href: "src/app/router.ts", icon: "ts" },
      { label: "auth.ts", href: "src/lib/auth.ts", icon: "ts" },
      { label: "Button.tsx", href: "src/components/Button.tsx", icon: "tsx" },
      {
        label: "Routing – Next.js docs",
        href: "nextjs.org/docs/app/building-your-application/routing",
        icon: "web",
      },
    ],
    more: [
      { label: "session.ts", href: "src/lib/session.ts", icon: "ts" },
      { label: "middleware.ts", href: "src/middleware.ts", icon: "ts" },
      {
        label: "Deep modules – APoSD",
        href: "web.stanford.edu/~ouster/cgi-bin/book.php",
        icon: "web",
      },
    ],
  },
  {
    id: "read",
    lane: 0,
    node: "dot",
    active: "Reading {n} of 7 files",
    done: "Read 7 files about routing and auth",
    ms: 1050,
    count: 7,
  },
  {
    id: "see",
    lane: 1,
    node: "fork",
    from: "read",
    dead: true,
    active: "Checking if middleware can handle the session",
    done: "Dead end: middleware can't read the request body",
    ms: 1100,
    pause: 500,
  },
  {
    id: "map",
    lane: 0,
    node: "dot",
    active: "Mapping how the modules depend on each other",
    done: "Mapped 12 module dependencies",
    ms: 900,
  },
  {
    id: "tests",
    lane: 1,
    node: "fork",
    from: "map",
    active: "Running the auth tests in parallel",
    done: "Ran 42 auth tests",
    ms: 1000,
  },
  {
    id: "fails",
    lane: 1,
    node: "dot",
    active: "Sorting out the 4 that touch the session",
    done: "4 tests touch session.ts",
    ms: 800,
    pause: 350,
  },
  {
    id: "merge",
    lane: 0,
    node: "merge",
    into: "fails",
    active: "Merging the test results",
    done: "Merged the test results",
    ms: 650,
  },
  {
    id: "spot",
    lane: 0,
    node: "dot",
    active: "Spotting shallow modules worth deepening",
    done: "Found 4 shallow modules",
    ms: 1000,
  },
  {
    id: "plan",
    lane: 0,
    node: "dot",
    active: "Drafting the refactor plan",
    done: "Drafted a 3-step refactor plan",
    ms: 1000,
  },
];

export const THINKING_DONE_LABEL = "Finished thinking";
export const THINKING_DONE_NOTE = "4 modules to deepen · 3 steps";
export const THINKING_LOOP_PAUSE_MS = 4000;
export const THINKING_START_DELAY_MS = 450;

/** Compute each row's start time and the total duration. */
export function thinkingSchedule(
  rows: ThinkingRow[],
  startDelay = THINKING_START_DELAY_MS
): { starts: number[]; total: number } {
  const starts = rows.reduce<number[]>((acc, row, i) => {
    acc.push(
      i ? acc[i - 1] + rows[i - 1].ms + (rows[i - 1].pause ?? 0) : startDelay
    );
    return acc;
  }, []);
  return {
    starts,
    total: starts[starts.length - 1] + rows[rows.length - 1].ms,
  };
}

const LANE_X = [10, 28] as const;

/* -------------------------------------------------------------------------- */
/*  Icons                                                                     */
/* -------------------------------------------------------------------------- */

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 5.25L7 8.75L10.5 5.25"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="6.25"
        cy="6.25"
        r="4.375"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M9.625 9.625L12.25 12.25"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
    >
      <circle cx="7" cy="7" r="7" />
      <path d="M4.2 7.2L6.1 9.1L9.8 5.2" pathLength={1} />
    </svg>
  );
}

const FILE_COLOR = "#519aba";

function ChipIcon({ icon }: { icon?: ChipIconKind }) {
  switch (icon) {
    case "ts":
      return (
        <svg width="14" height="13" viewBox="0 0 14 13" aria-hidden="true">
          <text
            x="7"
            y="10.2"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="800"
            fill={FILE_COLOR}
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            letterSpacing="-0.4"
          >
            TS
          </text>
        </svg>
      );
    case "tsx":
      return (
        <svg
          width="13"
          height="13"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <g stroke={FILE_COLOR} strokeWidth="1.05">
            <ellipse cx="7" cy="7" rx="5.9" ry="2.3" />
            <ellipse
              cx="7"
              cy="7"
              rx="5.9"
              ry="2.3"
              transform="rotate(60 7 7)"
            />
            <ellipse
              cx="7"
              cy="7"
              rx="5.9"
              ry="2.3"
              transform="rotate(120 7 7)"
            />
          </g>
          <circle cx="7" cy="7" r="1.3" fill={FILE_COLOR} />
        </svg>
      );
    case "web":
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="7"
            cy="7"
            r="5.25"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <path
            d="M7 1.75C5.6 3.25 4.9 5 4.9 7C4.9 9 5.6 10.75 7 12.25C8.4 10.75 9.1 9 9.1 7C9.1 5 8.4 3.25 7 1.75ZM1.75 7H12.25"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 14 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M7.875 1.75H4.083C3.439 1.75 2.917 2.272 2.917 2.917V11.083C2.917 11.728 3.439 12.25 4.083 12.25H9.917C10.561 12.25 11.083 11.728 11.083 11.083V4.958L7.875 1.75Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M7.875 1.75V4.958H11.083"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

/* -------------------------------------------------------------------------- */
/*  Chips                                                                     */
/* -------------------------------------------------------------------------- */

function positionTooltip(target: HTMLElement) {
  const tip = target.querySelector<HTMLElement>('[role="tooltip"]');
  if (!tip) return;
  const scale = target.getBoundingClientRect().width / target.offsetWidth || 1;
  const chipRect = target.getBoundingClientRect();
  const tipWidth = tip.offsetWidth * scale;
  let centered = chipRect.left + chipRect.width / 2 - tipWidth / 2;
  centered = Math.max(
    8,
    Math.min(centered, document.documentElement.clientWidth - 8 - tipWidth)
  );
  const shift = (centered - (chipRect.left + chipRect.width / 2 - tipWidth / 2)) / scale;
  tip.style.setProperty("--shift", `${shift}px`);
}

function Chip({
  chip,
  index,
}: {
  chip: ThinkingChip;
  index: number;
}) {
  const handlePointerEnter = (e: PointerEvent<HTMLSpanElement>) =>
    positionTooltip(e.currentTarget);
  const handleFocus = (e: FocusEvent<HTMLSpanElement>) =>
    positionTooltip(e.currentTarget);

  return (
    <span
      className="ts-chip"
      tabIndex={chip.href ? 0 : -1}
      style={{ "--i": index } as CSSProperties}
      onPointerEnter={handlePointerEnter}
      onFocus={handleFocus}
    >
      <ChipIcon icon={chip.icon} />
      {chip.label}
      {chip.href && (
        <span className="ts-tip" role="tooltip">
          {chip.href}
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Row node                                                                  */
/* -------------------------------------------------------------------------- */

function RowNode({
  row,
  active,
  left,
}: {
  row: ThinkingRow;
  active: boolean;
  left: number;
}) {
  let marker: ReactNode;
  if (row.node === "search") {
    marker = (
      <span className="ts-searchNode">
        <SearchIcon />
      </span>
    );
  } else if (row.node === "merge") {
    marker = <span className="ts-mergeNode" />;
  } else if (row.dead && !active) {
    marker = (
      <svg
        className="ts-deadNode"
        width="9"
        height="9"
        viewBox="0 0 9 9"
        aria-hidden="true"
      >
        <path d="M2 2L7 7M7 2L2 7" />
      </svg>
    );
  } else {
    marker = <span className="ts-dot" />;
  }

  return (
    <span className="ts-node" style={{ left }}>
      {marker}
      {active && <span className="ts-spin" />}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Graph                                                                     */
/* -------------------------------------------------------------------------- */

interface Edge {
  id: string;
  d: string;
  kind: "main" | "branch" | "dead";
}

function buildEdges(
  rows: ThinkingRow[],
  done: boolean,
  y: Record<string, number>
): Edge[] {
  const [mainX, laneX] = LANE_X;
  const edges: Edge[] = [];
  const mainNodes = rows.filter((r) => r.lane === 0).map((r) => r.id);
  if (done) mainNodes.push("done");

  for (let i = 1; i < mainNodes.length; i++) {
    const from = y[mainNodes[i - 1]];
    const to = y[mainNodes[i]];
    if (from != null && to != null) {
      edges.push({
        id: `main-${mainNodes[i]}`,
        d: `M${mainX} ${from}V${to}`,
        kind: "main",
      });
    }
  }

  rows.forEach((row, i) => {
    const to = y[row.id];
    if (to == null) return;

    if (row.node === "fork" && row.from && y[row.from] != null) {
      const from = y[row.from];
      edges.push({
        id: `fork-${row.id}`,
        d: `M${mainX} ${from}C${mainX} ${from + 12} ${laneX} ${from + 8} ${laneX} ${from + 20}V${to}`,
        kind: row.dead ? "dead" : "branch",
      });
    } else if (
      row.lane === 1 &&
      rows[i - 1]?.lane === 1 &&
      y[rows[i - 1].id] != null
    ) {
      edges.push({
        id: `branch-${row.id}`,
        d: `M${laneX} ${y[rows[i - 1].id]}V${to}`,
        kind: row.dead ? "dead" : "branch",
      });
    }

    if (row.node === "merge" && row.into && y[row.into] != null) {
      const from = y[row.into];
      edges.push({
        id: `merge-${row.id}`,
        d: `M${laneX} ${from}V${to - 20}C${laneX} ${to - 8} ${mainX} ${to - 12} ${mainX} ${to}`,
        kind: "branch",
      });
    }
  });

  return edges;
}

/* -------------------------------------------------------------------------- */
/*  Presentational timeline component                                         */
/* -------------------------------------------------------------------------- */

export function Thinking({
  rows = THINKING_ROWS,
  t = 0,
  total,
  startDelayMs = THINKING_START_DELAY_MS,
  doneLabel = THINKING_DONE_LABEL,
  doneNote = THINKING_DONE_NOTE,
  doneVerb = "Thought",
  defaultExpanded = true,
  liveHead = false,
  className,
  style,
}: ThinkingProps) {
  const timeline = useMemo(
    () => thinkingSchedule(rows, startDelayMs),
    [rows, startDelayMs]
  );
  const starts = timeline.starts;
  const totalMs = total ?? timeline.total;

  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showAllMore, setShowAllMore] = useState(false);
  const [layout, setLayout] = useState<{ y: Record<string, number>; h: number }>({
    y: {},
    h: 0,
  });

  const finished = t >= totalMs;

  /* Measure each row's vertical centre for the graph edges. */
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const next: Record<string, number> = {};
      list.querySelectorAll<HTMLLIElement>("li[data-id]").forEach((li) => {
        next[li.dataset.id ?? ""] = li.offsetTop + 10;
      });
      const h = list.offsetHeight;
      setLayout((prev) => {
        const same =
          prev.h === h &&
          Object.keys(next).length === Object.keys(prev.y).length &&
          Object.keys(next).every((key) => prev.y[key] === next[key]);
        return same ? prev : { y: next, h };
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  /* Animate the collapsed / expanded height of the whole component. */
  useLayoutEffect(() => {
    const root = rootRef.current;
    const wrap = wrapRef.current;
    const head = headRef.current;
    if (!root || !wrap || !head) return;
    const update = () => {
      root.style.height = `${
        expanded ? wrap.offsetHeight : head.offsetTop + head.offsetHeight
      }px`;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [expanded]);

  const visible = rows.filter((_, i) => starts[i] <= t);
  const lastIndex = visible.length - 1;
  const activeIndex =
    !finished &&
    lastIndex >= 0 &&
    t < starts[lastIndex] + rows[lastIndex].ms
      ? lastIndex
      : -1;

  const activeCount = (row: ThinkingRow, index: number) => {
    if (!row.count) return 0;
    return Math.min(
      row.count,
      Math.floor(((t - starts[index]) / row.ms) * row.count * 1.15) + 1
    );
  };

  const edges = buildEdges(visible, finished, layout.y);
  const seconds = Math.floor(t / 1000);

  const currentLabel =
    activeIndex >= 0
      ? {
          key: `${visible[activeIndex].id}-a`,
          text: visible[activeIndex].active.replace(
            "{n}",
            String(activeCount(visible[activeIndex], activeIndex))
          ),
        }
      : lastIndex >= 0
        ? { key: `${visible[lastIndex].id}-d`, text: visible[lastIndex].done }
        : { key: "start", text: "Thinking" };

  return (
    <div
      ref={rootRef}
      className={`ts-root${className ? ` ${className}` : ""}`}
      data-expanded={expanded}
      style={style}
    >
      <style>{THINKING_CSS}</style>
      <div ref={wrapRef}>
        <button
          ref={headRef}
          type="button"
          className="ts-head"
          data-live={liveHead && !finished}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="ts-lead">
            <ChevronIcon className="ts-chevron" />
          </span>
          {finished ? (
            <span
              className="ts-headDone ts-swap"
              key="done"
            >{`${doneVerb} for ${Math.max(1, seconds)}s`}</span>
          ) : liveHead ? (
            <Fragment>
              <span className="ts-liveLabel ts-swap" key={currentLabel.key}>
                <span className="ts-shimmer">{currentLabel.text}</span>
              </span>
              <span className="ts-timer">{seconds}s</span>
            </Fragment>
          ) : (
            <Fragment>
              <span className="ts-shimmer">Thinking</span>
              <span className="ts-timer">{seconds}s</span>
            </Fragment>
          )}
        </button>
        <div
          className="ts-graphWrap"
          aria-hidden={!expanded}
        >
          <svg
            className="ts-graph"
            width="40"
            height={layout.h}
            aria-hidden="true"
          >
            {edges.map((edge) => (
              <path
                key={edge.id}
                d={edge.d}
                className="ts-edge"
                data-kind={edge.kind}
                pathLength={edge.kind === "dead" ? undefined : 1}
              />
            ))}
          </svg>
          <ol
            ref={listRef}
            className="ts-list"
            aria-live="polite"
            aria-label="Thinking steps"
          >
            {visible.map((row, index) => {
              const isActive = index === activeIndex;
              const text = isActive
                ? row.active.replace(
                    "{n}",
                    String(activeCount(row, index))
                  )
                : row.done;
              const allChips =
                row.more && showAllMore
                  ? [...(row.chips ?? []), ...row.more]
                  : row.chips;
              const showChips =
                allChips &&
                (row.node === "search" || !isActive);

              return (
                <li
                  key={row.id}
                  data-id={row.id}
                  className="ts-row"
                  data-lane={row.lane}
                  data-active={isActive}
                  data-node={row.node}
                  data-dead={!!row.dead}
                >
                  <RowNode
                    row={row}
                    active={isActive}
                    left={LANE_X[row.lane]}
                  />
                  <div className="ts-body">
                    <div className="ts-line">
                      <span className="ts-label">
                        <span
                          key={isActive ? "a" : "d"}
                          className={
                            isActive ? "ts-shimmer" : "ts-swap"
                          }
                        >
                          {text}
                        </span>
                      </span>
                    </div>
                    {showChips && (
                      <div className="ts-chips">
                        {allChips.map((chip, chipIndex) => (
                          <Chip
                            key={chip.label}
                            chip={chip}
                            index={
                              row.chips && chipIndex >= row.chips.length
                                ? chipIndex - row.chips.length
                                : chipIndex
                            }
                          />
                        ))}
                        {row.more && !showAllMore && (
                          <button
                            type="button"
                            className="ts-more"
                            style={
                              { "--i": row.chips?.length ?? 0 } as CSSProperties
                            }
                            onClick={() => setShowAllMore(true)}
                          >
                            +{row.more.length} more
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
            {finished && (
              <li
                data-id="done"
                className="ts-row ts-finish"
                data-lane={0}
              >
                <span
                  className="ts-node"
                  style={{ left: LANE_X[0] }}
                >
                  <CheckIcon className="ts-check" />
                </span>
                <div className="ts-body">
                  <div className="ts-line">
                    <span className="ts-label">{doneLabel}</span>
                    {doneNote && <span className="ts-note">{doneNote}</span>}
                  </div>
                </div>
              </li>
            )}
          </ol>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Timed / looping wrapper                                                   */
/* -------------------------------------------------------------------------- */

export function ThinkingState({
  demo = false,
  loopPauseMs = THINKING_LOOP_PAUSE_MS,
  onRestart,
  rows = THINKING_ROWS,
  startDelayMs = THINKING_START_DELAY_MS,
  ...rest
}: ThinkingStateProps) {
  const total = useMemo(
    () => thinkingSchedule(rows, startDelayMs).total,
    [rows, startDelayMs]
  );
  const [time, setTime] = useState(0);
  const finished = time >= total;

  useEffect(() => {
    const start = performance.now();
    setTime(0);
    const id = setInterval(() => {
      const elapsed = performance.now() - start;
      setTime(Math.min(elapsed, total));
      if (elapsed >= total) clearInterval(id);
    }, 80);
    return () => clearInterval(id);
  }, [total]);

  useEffect(() => {
    if (!finished || !demo) return;
    const id = setTimeout(() => onRestart?.(), loopPauseMs);
    return () => clearTimeout(id);
  }, [finished, demo, onRestart, loopPauseMs]);

  return (
    <Thinking
      rows={rows}
      t={time}
      total={total}
      startDelayMs={startDelayMs}
      {...rest}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles (single-file, mirrors the captured design tokens)                  */
/* -------------------------------------------------------------------------- */

const THINKING_CSS = `
.ts-root{
  --halo:#ebebeb;
  --bg-primary:#fff;
  --border:#e0e0e0;
  --text-primary:#1f1f1f;
  --text-secondary:#666;
  --text-tertiary:#999;
  --blue-500:#3b82f6;
  --blue-600:#2563eb;
  --line:#cbcbcb;
  --line-dim:#dcdcdc;
  --ease-out:cubic-bezier(.16, 1, .3, 1);
  --pop:cubic-bezier(.3, 1.45, .5, 1);
  box-sizing:border-box;
  overflow-clip-margin:48px;
  width:min(560px, 100%);
  transition:height .45s var(--ease-out);
  font-family:var(--font-inter3), "Inter", ui-sans-serif, system-ui, sans-serif;
  letter-spacing:-.03px;
  color:var(--text-primary);
  -webkit-font-smoothing:antialiased;
  -moz-osx-font-smoothing:grayscale;
  animation:ts-rise .8s var(--ease-out) both;
  font-weight:460;
  position:relative;
  overflow:clip;
}
@keyframes ts-rise{0%{opacity:0;filter:blur(4px);transform:translateY(12px)}to{opacity:1;filter:none;transform:none}}
.ts-head{width:100%;height:20px;font:inherit;letter-spacing:inherit;text-align:left;color:var(--text-primary);cursor:pointer;background:0 0;border:0;border-radius:6px;grid-template-columns:32px auto 1fr;align-items:center;column-gap:8px;margin:0;padding:0;font-size:13px;line-height:20px;display:grid}
.ts-head:focus-visible{outline:2px solid var(--blue-600);outline-offset:3px}
.ts-lead{width:20px;height:20px;color:var(--text-tertiary);justify-content:center;align-items:center;display:flex}
.ts-chevron{transition:transform .3s var(--ease-out)}
.ts-head[aria-expanded=false] .ts-chevron{transform:rotate(-90deg)}
.ts-head:hover .ts-lead{color:var(--text-secondary)}
.ts-timer{color:var(--text-tertiary);font-variant-numeric:tabular-nums;font-size:12px}
.ts-head[data-live=true]{grid-template-columns:32px minmax(0,max-content) 1fr}
.ts-liveLabel{min-width:0}
.ts-liveLabel .ts-shimmer{text-overflow:ellipsis;white-space:nowrap;display:block;overflow:hidden}
.ts-headDone{color:var(--text-secondary);grid-column:2}
.ts-swap{animation:ts-swapIn .35s var(--ease-out) both;display:inline-block}
@keyframes ts-swapIn{0%{opacity:0;filter:blur(2px);transform:translateY(3px)}}
.ts-shimmer{background:linear-gradient(90deg, var(--shimmer-base,var(--text-primary)) 0%, var(--shimmer-base,var(--text-primary)) 38%, var(--shimmer-glint,var(--text-tertiary)) 50%, var(--shimmer-base,var(--text-primary)) 62%, var(--shimmer-base,var(--text-primary)) 100%);color:#0000;background-size:250% 100%;-webkit-background-clip:text;background-clip:text;animation:1.8s linear infinite ts-shimmer;display:inline-block}
@keyframes ts-shimmer{0%{background-position:100% 0}to{background-position:-150% 0}}
.ts-graphWrap{margin-top:12px;transition:opacity .25s;position:relative}
.ts-root[data-expanded=false] .ts-graphWrap{opacity:0;pointer-events:none}
.ts-graph{pointer-events:none;position:absolute;top:0;left:0;overflow:visible}
.ts-edge{fill:none;stroke:var(--line);stroke-width:1.25px;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1px;animation:ts-draw .5s var(--ease-out) forwards}
.ts-edge[data-kind=branch]{stroke:var(--line-dim)}
.ts-edge[data-kind=dead]{stroke:var(--line-dim);stroke-dasharray:2 3;stroke-dashoffset:0;animation:.4s both ts-fadeIn}
@keyframes ts-draw{to{stroke-dashoffset:0}}
@keyframes ts-fadeIn{0%{opacity:0}to{opacity:1}}
.ts-list{flex-direction:column;gap:12px;margin:0;padding:0;list-style:none;display:flex;position:relative}
.ts-row{animation:ts-rowIn .45s var(--ease-out) both;grid-template-columns:40px minmax(0,1fr);display:grid;position:relative}
@keyframes ts-rowIn{0%{opacity:0;filter:blur(2px);transform:translateY(5px)}}
.ts-node{z-index:1;place-items:center;display:grid;position:absolute;top:10px;transform:translate(-50%,-50%)}
.ts-dot{width:7px;height:7px;box-shadow:0 0 0 3px var(--halo);animation:ts-nodeIn .4s var(--pop) both;background:#b8b8b8;border-radius:50%;transition:background-color .3s}
.ts-row[data-lane="1"] .ts-dot{background:#d2d2d2;width:6px;height:6px}
.ts-row[data-active=true] .ts-dot{background:var(--text-primary)}
.ts-row[data-lane="1"][data-active=true] .ts-dot{background:var(--text-tertiary)}
.ts-searchNode{background:var(--halo);width:18px;height:18px;color:var(--text-secondary);animation:ts-nodeIn .4s var(--pop) both;border-radius:50%;place-items:center;display:grid}
.ts-row[data-active=true] .ts-searchNode{color:var(--text-primary)}
.ts-mergeNode{box-sizing:border-box;background:var(--halo);width:9px;height:9px;box-shadow:0 0 0 2.5px var(--halo);animation:ts-nodeIn .4s var(--pop) both;border:1.5px solid #9a9a9a;border-radius:50%}
.ts-row[data-active=true] .ts-mergeNode{border-color:var(--text-primary)}
.ts-deadNode{background:var(--halo);box-shadow:0 0 0 3px var(--halo);animation:ts-nodeIn .4s var(--pop) both;border-radius:50%;display:block}
.ts-deadNode path{fill:none;stroke:#c4c4c4;stroke-width:1.4px;stroke-linecap:round}
@keyframes ts-nodeIn{0%{opacity:0;transform:scale(.3)}}
.ts-row[data-node=fork] .ts-dot,.ts-row[data-node=fork] .ts-spin,.ts-mergeNode{animation-delay:.35s}
.ts-row[data-node=fork] .ts-spin{opacity:0;animation:.8s linear .35s infinite ts-spin,.2s .35s forwards ts-fadeIn}
.ts-spin{box-sizing:border-box;border:1.25px solid #0000;border-top-color:var(--text-primary);border-right-color:var(--text-primary);border-radius:50%;width:15px;height:15px;animation:.8s linear infinite ts-spin;position:absolute}
.ts-row[data-node=search] .ts-spin{width:22px;height:22px}
.ts-row[data-lane="1"] .ts-spin{border-top-color:var(--text-tertiary);border-right-color:var(--text-tertiary);width:13px;height:13px}
@keyframes ts-spin{to{transform:rotate(360deg)}}
.ts-body{grid-column:2;min-width:0}
.ts-line{align-items:center;gap:8px;min-height:20px;display:flex}
.ts-label{min-width:0;color:var(--text-secondary);white-space:nowrap;text-overflow:ellipsis;font-size:13px;line-height:20px;overflow:hidden}
.ts-row[data-active=true] .ts-label{color:var(--text-primary)}
.ts-row[data-lane="1"] .ts-label{color:var(--text-tertiary)}
.ts-row[data-lane="1"][data-active=true] .ts-label{color:var(--text-secondary)}
.ts-row[data-lane="1"] .ts-shimmer{--shimmer-base:var(--text-secondary);--shimmer-glint:#c4c4c4}
.ts-chips{flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0 2px;display:flex}
.ts-chip,.ts-more{animation:ts-chipIn .4s var(--pop) both;animation-delay:calc(var(--i) * .11s + .12s)}
@keyframes ts-chipIn{0%{opacity:0;transform:scale(.85)translateY(2px)}}
.ts-chip{background:var(--bg-primary);height:24px;color:var(--text-secondary);white-space:nowrap;cursor:default;border-radius:10000px;outline:none;align-items:center;gap:6px;padding:0 9px 0 6px;font-size:12px;line-height:16px;transition:transform .15s,box-shadow .15s;display:inline-flex;position:relative;box-shadow:0 0 0 .75px #0000000f,0 1px 2px #0000000a}
.ts-chip svg{flex:none;display:block}
.ts-chip:hover{transform:translateY(-1px);box-shadow:0 0 0 .75px #00000014,0 3px 8px #0000000f}
.ts-chip:focus-visible{box-shadow:0 0 0 2px var(--halo), 0 0 0 4px var(--blue-600)}
.ts-more{height:24px;font:inherit;letter-spacing:inherit;color:var(--text-tertiary);cursor:pointer;background:0 0;border:0;border-radius:6px;padding:0 4px;font-size:12px;line-height:16px;transition:color .15s}
.ts-more:hover{color:var(--text-secondary)}
.ts-more:focus-visible{outline:2px solid var(--blue-600);outline-offset:0}
.ts-tip{z-index:2;background:var(--bg-primary);border:.75px solid var(--border);max-width:300px;font-family:var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace;letter-spacing:0;color:var(--text-secondary);white-space:nowrap;text-overflow:ellipsis;pointer-events:none;opacity:0;transform:translate(calc(-50% + var(--shift,0px)), 3px);border-radius:8px;padding:5px 8px;font-size:11px;line-height:15px;transition:opacity .15s,transform .15s;position:absolute;bottom:calc(100% + 7px);left:50%;overflow:hidden;box-shadow:0 6px 17px #0000000f}
.ts-chip:hover .ts-tip,.ts-chip:focus-visible .ts-tip{opacity:1;transform:translate(calc(-50% + var(--shift,0px)), 0);transition-delay:.2s}
.ts-finish .ts-label{color:var(--text-primary)}
.ts-note{color:var(--text-tertiary);font-size:12px;animation:.4s .3s both ts-fadeIn}
.ts-check{box-shadow:0 0 0 3px var(--halo);animation:ts-checkPop .5s var(--pop) both;border-radius:50%;display:block;overflow:visible}
.ts-check circle{fill:var(--blue-500)}
.ts-check path{fill:none;stroke:#fff;stroke-width:1.5px;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1px;animation:.35s ease-out .25s forwards ts-draw}
@keyframes ts-checkPop{0%{opacity:0;transform:scale(.4)}}
[data-theme=dark] .ts-root{color-scheme:dark;--halo:#111;--bg-primary:#1a1a1a;--border:#2e2e2e;--text-primary:#ededed;--text-secondary:#a1a1a1;--text-tertiary:#6b6b6b;--blue-600:#4c8df7;--line:#404040;--line-dim:#303030}
[data-theme=dark] .ts-dot{background:#5e5e5e}
[data-theme=dark] .ts-row[data-lane="1"] .ts-dot{background:#444}
[data-theme=dark] .ts-row[data-lane="1"][data-active=true] .ts-dot{background:var(--text-tertiary)}
[data-theme=dark] .ts-mergeNode{border-color:#767676}
[data-theme=dark] .ts-row[data-active=true] .ts-mergeNode{border-color:var(--text-primary)}
[data-theme=dark] .ts-deadNode path{stroke:#4a4a4a}
[data-theme=dark] .ts-row[data-lane="1"] .ts-shimmer{--shimmer-glint:#4a4a4a}
[data-theme=dark] .ts-chip{box-shadow:0 0 0 .75px #ffffff14}
[data-theme=dark] .ts-chip:hover{box-shadow:0 0 0 .75px #ffffff1f,0 3px 8px #0006}
[data-theme=dark] .ts-chip:focus-visible{box-shadow:0 0 0 2px var(--halo), 0 0 0 4px var(--blue-600)}
[data-theme=dark] .ts-tip{box-shadow:0 8px 24px #00000073}
@media (prefers-reduced-motion:reduce){
  .ts-root{transition:none;animation:none}
  .ts-row,.ts-chip,.ts-more,.ts-note,.ts-swap,.ts-check,.ts-dot,.ts-searchNode,.ts-mergeNode,.ts-deadNode{animation:none}
  .ts-edge{stroke-dashoffset:0;animation:none}
  .ts-spin{animation:none}
  .ts-shimmer{color:var(--text-primary);background:0 0;animation:none}
  .ts-check path{stroke-dashoffset:0;animation:none}
}
`;
