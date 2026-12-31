import type { ReactNode } from "react";
import { cn } from "cn";
import type { SolutionTabStatus } from "../types";

export function Badge({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  if (children === null || children === undefined || children === "") {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-1 rounded-2xl [corner-shape:squircle] text-xs font-medium capitalize text-muted-foreground bg-accent",
        className
      )}
    >
      {children}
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
