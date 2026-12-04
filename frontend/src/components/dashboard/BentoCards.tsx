import { useState, useRef } from "react";
import {
  Cog,
  Lock,
  HardDrive,
  Clock4,
  Info,
  Pencil,
  Trash2,
  Play,
  Download,
  Database,
  Cpu,
  Eye,
  Gamepad2,
} from "lucide-react";
import { timeAgo } from "../../utils/time";
import { getGameDefinition } from "../../constants/games";
import {
  Menubar,
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
} from "../ui/menubar";
import { cn } from "cn";

interface MenuItemConfig {
  id: string;
  label: string;
  icon: React.ReactNode;
  isDestructive?: boolean;
}

function getMenuItemsForKind(kind: string, hasDataset = false): MenuItemConfig[] {
  const items: MenuItemConfig[] = [];

  // Common: info
  items.push({
    id: "details",
    label: "View Details",
    icon: <Info className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
  });

  // Kind-specific
  if (kind === "model") {
    items.push(
      {
        id: "autoplay",
        label: "Start Autoplay",
        icon: <Play className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      },
      {
        id: "download",
        label: "Download Model",
        icon: <Download className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      }
    );
    if (hasDataset) {
      items.push({
        id: "dataset",
        label: "Download Dataset",
        icon: <Database className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      });
    }
  } else if (kind === "gameplay") {
    items.push(
      {
        id: "train-model",
        label: "Start Training",
        icon: <Cpu className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      },
      {
        id: "download",
        label: "Download Gameplay",
        icon: <Download className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      }
    );
  } else if (kind === "playback") {
    items.push(
      {
        id: "visualize",
        label: "Open Visualizer",
        icon: <Eye className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      },
      {
        id: "download",
        label: "Download Autoplay",
        icon: <Download className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
      }
    );
  }

  const noun = kind === "gameplay" ? "Gameplay" : kind === "playback" ? "Autoplay" : "Model";

  // Common: rename
  items.push({
    id: "rename",
    label: `Rename ${noun}`,
    icon: <Pencil className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
  });

  // Common: delete (last, no separator)
  items.push({
    id: "delete",
    label: `Delete ${noun}`,
    icon: <Trash2 className="size-4 shrink-0 text-neutral-400 group-hover:text-white group-focus:text-white transition-colors" />,
    isDestructive: true,
  });

  return items;
}

function CardShell({
  title,
  subtitle = "Game",
  modelType = "Model",
  kind = "model",
  hasDataset = false,
  timestamp,
  rowSpan,
  badge = "Private",
  icon,
  onClick,
  onAction,
}: {
  title: string;
  subtitle?: string;
  modelType?: string;
  kind?: "model" | "gameplay" | "playback" | string;
  hasDataset?: boolean;
  timestamp: any;
  rowSpan: string;
  badge?: string;
  icon?: string;
  onClick?: () => void;
  onAction?: (actionId: string) => void;
}) {
  const [menuValue, setMenuValue] = useState<string>("");
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuValue("options");
  };

  const handleTouchStart = () => {
    longPressTimerRef.current = setTimeout(() => {
      setMenuValue("options");
    }, 500);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCardClick = () => {
    if (menuValue) {
      setMenuValue("");
      return;
    }
    onClick?.();
  };

  const menuItems = getMenuItemsForKind(kind, hasDataset);

  return (
    <div
      onClick={handleCardClick}
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchEnd={cancelLongPress}
      onTouchMove={cancelLongPress}
      className={`min-w-0 border-2 border-border rounded-xl text-card-foreground p-1 col-span-1 sm:col-span-2 select-none hover:border-muted-foreground/40 transition-colors ${rowSpan} ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      <div className="bg-card rounded-xl shadow-sm h-full p-5 flex flex-col justify-between">
        <div className="flex justify-between items-center">
          <div className="flex gap-2 items-center">
            <Menubar
              value={menuValue}
              onValueChange={setMenuValue}
              className="border-none bg-transparent p-0 h-auto shadow-none"
            >
              <MenubarMenu value="options">
                <MenubarTrigger
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  className="cursor-pointer"
                >
                  <Cog className="size-5" />
                </MenubarTrigger>
                <MenubarContent
                  align="start"
                  sideOffset={6}
                  className="z-50 min-w-44 bg-neutral-950 text-white border border-neutral-800 rounded-xl p-1.5 flex flex-col gap-0.5"
                >
                  {menuItems.map((item) => (
                    <MenubarItem
                      key={item.id}
                      variant={item.isDestructive ? "destructive" : "default"}
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuValue("");
                        onAction?.(item.id);
                      }}
                      className={cn(
                        "group flex items-center gap-2.5 px-3 py-2 rounded-md cursor-pointer transition-colors outline-hidden select-none text-neutral-300"
                      )}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </MenubarItem>
                  ))}
                </MenubarContent>
              </MenubarMenu>
            </Menubar>
            <span className="text-xs text-foreground/80 truncate max-w-40">{title}</span>
          </div>
          <div className="flex justify-center items-center gap-3">
            <div className="flex items-center gap-1 text-foreground/80">
              {badge === "Local" ? <HardDrive className="size-3" /> : <Lock className="size-3" />}
              <span className="text-xs">{badge}</span>
            </div>
            <div className="flex items-center gap-1 text-foreground/80">
              <Clock4 className="size-3" /><span className="text-xs">{timeAgo(timestamp)}</span>
            </div>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center py-4">
          <div className="flex gap-5 items-center justify-center">
            {icon ? (
              <img src={icon} className="h-10 w-10 object-contain" alt={subtitle} />
            ) : (
              <Gamepad2 className="h-10 w-10 text-muted-foreground" />
            )}
            <div style={{ fontFamily: "'Press Start 2P', monospace" }} className="text-xs sm:text-sm">
              <div>{subtitle}</div>
              <div className="text-[10px] sm:text-xs text-muted-foreground mt-1">{modelType}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ModelCard({
  model,
  isLocal,
  onClick,
  onAction,
}: {
  model: any;
  isLocal?: boolean;
  onClick?: () => void;
  onAction?: (actionId: string) => void;
}) {
  const def = getGameDefinition(model.game || "");
  const modelTypeRaw = model.metadata?.model_type || "decision_tree";
  const hasDataset = Boolean(model.metadata?.dataset);
  const title = model.display_name || model.id;
  return (
    <CardShell
      title={title}
      subtitle={def?.name || "Game"}
      icon={def?.thumbnail}
      modelType={String(modelTypeRaw).replace(/_/g, " ")}
      kind="model"
      hasDataset={hasDataset}
      timestamp={model.created_at}
      rowSpan="row-span-1 sm:row-span-3"
      badge={isLocal ? "Local" : "Private"}
      onClick={onClick}
      onAction={onAction}
    />
  );
}

export function GameplayCard({
  gameplay,
  isLocal,
  onClick,
  onAction,
}: {
  gameplay: any;
  isLocal?: boolean;
  onClick?: () => void;
  onAction?: (actionId: string) => void;
}) {
  const def = getGameDefinition(gameplay.game || "");
  const title = gameplay.display_name || gameplay.id;
  return (
    <CardShell
      title={title}
      subtitle={def?.name || "Game"}
      icon={def?.thumbnail}
      modelType="Gameplay"
      kind="gameplay"
      timestamp={gameplay.created_at}
      rowSpan="row-span-1 sm:row-span-2"
      badge={isLocal ? "Local" : "Private"}
      onClick={onClick}
      onAction={onAction}
    />
  );
}

export function PlaybackCard({
  playback,
  isLocal,
  onClick,
  onAction,
}: {
  playback: any;
  isLocal?: boolean;
  onClick?: () => void;
  onAction?: (actionId: string) => void;
}) {
  const def = getGameDefinition(playback.game || "");
  const playbackModelType = playback.metadata?.info?.model_type || "Autoplay";
  const title = playback.display_name || playback.id;
  return (
    <CardShell
      title={title}
      subtitle={def?.name || "Game"}
      icon={def?.thumbnail}
      modelType={String(playbackModelType).replace(/_/g, " ")}
      kind="playback"
      timestamp={playback.created_at}
      rowSpan="row-span-1 sm:row-span-2"
      badge={isLocal ? "Local" : "Private"}
      onClick={onClick}
      onAction={onAction}
    />
  );
}
