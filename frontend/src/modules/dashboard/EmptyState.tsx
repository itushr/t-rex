import { memo } from "react";

const PIXEL_FONT_STYLE = { fontFamily: "'Press Start 2P', monospace" } as const;

export const EmptyState = memo(function EmptyState() {
  return (
    <div className="text-center py-24 text-muted-foreground">
      <p className="text-lg uppercase tracking-widest" style={PIXEL_FONT_STYLE}>
        You have no data
      </p>
      <p className="text-2xl font-handwriting mt-2 text-muted-foreground/60">
        Record a game or train a model to get started
      </p>
    </div>
  );
});
