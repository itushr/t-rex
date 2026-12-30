import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Search, ThumbsUp } from "lucide-react";
import Header from "@/components/Header";
import { apiUrl } from "@/config/api";
import { DifficultyBadge } from "../challenge/components/StatusBadge";
import { SkeletonBlock } from "../challenge/components/SkeletonBlock";
import type { ChallengeDifficulty, ChallengeType } from "../challenge/types";

export interface ChallengeListItem {
  _id: string;
  frontendId: number;
  slug: string;
  title: string;
  game: string;
  difficulty: ChallengeDifficulty;
  type: ChallengeType;
  acceptance_ratio?: number | null;
  like_count?: number | null;
  dislike_count?: number | null;
}

type TypeFilter = "all" | ChallengeType;
type DifficultyFilter = "all" | ChallengeDifficulty;

export function ChallengesPage() {
  const [challenges, setChallenges] = useState<ChallengeListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [diffFilter, setDiffFilter] = useState<DifficultyFilter>("all");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(apiUrl("/api/challenges"), {
      method: "GET",
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as {
          challenges?: ChallengeListItem[];
          detail?: string;
        } | null;
        if (!res.ok) {
          throw new Error(body?.detail || `Failed to load challenges (${res.status})`);
        }
        return Array.isArray(body?.challenges) ? body.challenges : [];
      })
      .then((items) => {
        if (!controller.signal.aborted) {
          setChallenges(items);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Failed to load challenges");
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadNonce]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return challenges.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (diffFilter !== "all" && item.difficulty !== diffFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.game.toLowerCase().includes(q) ||
        String(item.frontendId).includes(q)
      );
    });
  }, [challenges, query, typeFilter, diffFilter]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col px-4 py-6 sm:px-6 sm:py-10">
      <Header />

      <main className="mt-10 max-w-4xl w-full mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Challenges
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Build, train, and benchmark ML agents across interactive game problems.
            </p>
          </div>
          {!loading && !error && (
            <span className="text-xs font-mono text-muted-foreground">
              {filtered.length} of {challenges.length} problems
            </span>
          )}
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search challenges by title, ID, or game..."
              className="w-full h-10 rounded-lg bg-card border border-border pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-card border border-border p-1">
              {(["all", "immitation", "reinforcement"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                    typeFilter === t
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg bg-card border border-border p-1">
              {(["all", "easy", "medium", "hard"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDiffFilter(d)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                    diffFilter === d
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* List Container */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          {loading ? (
            <div className="divide-y divide-border/70">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <SkeletonBlock className="h-5 w-64" />
                    <div className="flex items-center gap-2">
                      <SkeletonBlock className="h-5 w-16 rounded-full" />
                      <SkeletonBlock className="h-5 w-24 rounded-full" />
                    </div>
                  </div>
                  <SkeletonBlock className="h-5 w-20" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-destructive">{error}</p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="h-8 px-4 rounded-lg bg-secondary text-secondary-foreground hover:bg-accent text-xs font-medium transition-colors cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center space-y-1">
              <p className="text-sm font-medium text-foreground">No challenges found</p>
              <p className="text-xs text-muted-foreground">
                {challenges.length === 0
                  ? "No challenges have been published yet."
                  : "Try adjusting your search or filters."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {filtered.map((item) => {
                const href = `/challenge/${encodeURIComponent(item.slug || item._id)}`;
                const hasAcceptance =
                  typeof item.acceptance_ratio === "number" &&
                  Number.isFinite(item.acceptance_ratio);
                const hasLikes =
                  typeof item.like_count === "number" &&
                  Number.isFinite(item.like_count);

                return (
                  <Link
                    key={item._id}
                    to={href}
                    className="group px-5 py-4 flex items-center justify-between gap-4 hover:bg-muted/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-sm text-muted-foreground shrink-0">
                          {item.frontendId}.
                        </span>
                        <span className="text-base font-medium text-foreground truncate group-hover:underline">
                          {item.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <DifficultyBadge difficulty={item.difficulty} />
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground capitalize">
                          {item.type}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-muted text-muted-foreground">
                          {item.game}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-4 text-xs text-muted-foreground">
                      {hasAcceptance && (
                        <span className="hidden sm:inline font-mono tabular-nums">
                          {item.acceptance_ratio!.toFixed(1)}% acc
                        </span>
                      )}
                      {hasLikes && (
                        <span className="hidden sm:inline-flex items-center gap-1 tabular-nums">
                          <ThumbsUp className="size-3.5" />
                          {item.like_count}
                        </span>
                      )}
                      <ArrowUpRight className="size-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default ChallengesPage;
