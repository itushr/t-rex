import { cn } from "cn";
import type { ChallengeDifficulty, SolutionTabStatus } from "../types";

export function DifficultyBadge({
  difficulty,
}: {
  difficulty?: ChallengeDifficulty | null;
}) {
  if (!difficulty) return null;

  const styles: Record<ChallengeDifficulty, string> = {
    easy: "bg-muted text-foreground",
    medium: "bg-secondary text-secondary-foreground border border-border",
    hard: "bg-destructive/12 text-destructive",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize",
        styles[difficulty]
      )}
    >
      {difficulty}
    </span>
  );
}

export function TabStatusLabel({ status }: { status: SolutionTabStatus }) {
  if (status === "open" || status === "hidden") return null;

  return (
    <span className="text-xs font-medium text-muted-foreground">
      {status === "read_only" ? "Read only" : "Test only"}
    </span>
  );
}
