import type { ReactNode } from "react";
import { cn } from "cn";

interface PaneCardProps {
  children: ReactNode;
  className?: string;
}

export function PaneCard({ children, className }: PaneCardProps) {
  return (
    <section
      className={cn(
        "flex flex-col min-h-0 min-w-0 bg-card text-card-foreground border border-border rounded-2xl [corner-shape:squircle] overflow-hidden",
        className
      )}
    >
      {children}
    </section>
  );
}
