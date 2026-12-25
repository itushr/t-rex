import { memo } from "react";
import { Link } from "react-router";
import { Clock4, Cog, Gamepad2, Lock } from "lucide-react";
import type { DashboardListItem } from "../../components/modules/fileApi";
import { formatTimeAgo, getCardSubtitle, getGameCardMeta } from "./metadata";

const PIXEL_FONT_STYLE = { fontFamily: "'Press Start 2P', monospace" } as const;

interface DashboardCardProps {
  item: DashboardListItem;
  onSelectModel: (item: DashboardListItem) => void;
}

export const DashboardCard = memo(function DashboardCard({
  item,
  onSelectModel,
}: DashboardCardProps) {
  const game = getGameCardMeta(item.game);
  const subtitle = getCardSubtitle(item);
  const title = item.display_name || item.id;
  const ago = formatTimeAgo(item.timestamp);
  const rowSpan = item.type === "model" ? "row-span-1 sm:row-span-3" : "row-span-1 sm:row-span-2";
  const cardClass = `block text-left min-w-0 border-2 border-border rounded-xl text-card-foreground p-1 col-span-1 sm:col-span-2 select-none hover:border-muted-foreground/40 transition-colors cursor-pointer ${rowSpan}`;

  const inner = (
    <div className="bg-card rounded-xl shadow-sm h-full p-5 flex flex-col justify-between">
      <div className="flex justify-between items-center gap-2">
        <div className="flex gap-2 items-center min-w-0">
          <Cog className="size-5 shrink-0" />
          <span className="text-xs text-foreground/80 truncate max-w-40">{title}</span>
        </div>
        <div className="flex justify-center items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 text-foreground/80">
            <Lock className="size-3" />
            <span className="text-xs">Private</span>
          </div>
          <div className="flex items-center gap-1 text-foreground/80">
            <Clock4 className="size-3" />
            <span className="text-xs">{ago}</span>
          </div>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center py-4">
        <div className="flex gap-5 items-center justify-center">
          {game.thumbnail ? (
            <img
              src={game.thumbnail}
              className="h-10 w-10 object-contain"
              alt={game.name}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <Gamepad2 className="h-10 w-10 text-muted-foreground" />
          )}
          <div style={PIXEL_FONT_STYLE} className="text-xs sm:text-sm">
            <div>{game.name}</div>
            <div className="text-[10px] sm:text-xs text-muted-foreground mt-1">{subtitle}</div>
          </div>
        </div>
      </div>
    </div>
  );

  if (item.type === "model") {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectModel(item)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectModel(item);
          }
        }}
        className={cardClass}
      >
        {inner}
      </div>
    );
  }

  return (
    <Link to={`/lab/autoplay/${encodeURIComponent(item.id)}`} className={cardClass}>
      {inner}
    </Link>
  );
});
