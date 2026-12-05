import { MouseEvent, PointerEvent, useEffect, useRef, useState } from "react";
import { Header } from "../components/Header";
import { SUPPORTED_GAMES, GameDefinition } from "../constants/games";
import { navigateTo } from "../utils/navigation";

function handleSpaNavigation(e: MouseEvent<HTMLAnchorElement>, href: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigateTo(href);
}

function GameCard({
  game,
  isOpen,
  onSelect,
}: {
  game: GameDefinition;
  isOpen: boolean;
  onSelect: (gameId: string) => void;
}) {
  const imitationHref = `/try-web/immitation/${game.id}`;
  const reinforcementHref = `/try-web/reinforcement/${game.id}`;
  const suppressNextTouchNavRef = useRef(false);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" && !isOpen) {
      suppressNextTouchNavRef.current = true;
      onSelect(game.id);
    } else {
      suppressNextTouchNavRef.current = false;
    }
  };

  const handleOptionClick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (suppressNextTouchNavRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextTouchNavRef.current = false;
      return;
    }
    e.stopPropagation();
    handleSpaNavigation(e, href);
  };

  return (
    <div
      data-game-card={game.id}
      role="button"
      tabIndex={0}
      aria-expanded={isOpen}
      onPointerDown={handlePointerDown}
      onClick={() => onSelect(game.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(game.id);
        }
      }}
      className="group w-full border-2 border-border rounded-xl text-card-foreground p-1 hover:border-muted-foreground/40 transition-all hover:scale-[1.02] cursor-pointer focus:outline-none focus:border-muted-foreground/60"
    >
      <div className="relative overflow-hidden bg-card rounded-xl shadow-sm px-6 py-12 flex flex-col items-center justify-center gap-5 min-h-56">
        <img src={game.thumbnail} className="h-24 w-24 object-contain" alt={game.name} />
        <div
          style={{ fontFamily: "'Press Start 2P', monospace" }}
          className="text-sm sm:text-base font-bold text-foreground whitespace-nowrap text-center"
        >
          {game.name}
        </div>

        <div
          className={`absolute inset-0 grid grid-cols-2 transition-opacity duration-200 group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto ${
            isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
          }`}
        >
          <a
            href={imitationHref}
            onClick={(e) => handleOptionClick(e, imitationHref)}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
            className="flex items-center justify-center bg-red-600/85 hover:bg-red-600/95 text-white text-[10px] sm:text-xs font-bold tracking-tight transition-colors cursor-pointer select-none px-2 text-center"
          >
            IMMITATION
          </a>
          <a
            href={reinforcementHref}
            onClick={(e) => handleOptionClick(e, reinforcementHref)}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
            className="flex items-center justify-center bg-blue-600/85 hover:bg-blue-600/95 text-white text-[10px] sm:text-xs font-bold tracking-tight transition-colors cursor-pointer select-none px-2 text-center"
          >
            REINFORCEMENT
          </a>
        </div>
      </div>
    </div>
  );
}

export function TryWeb() {
  const games = SUPPORTED_GAMES.filter((g) => g.isAvailable);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  useEffect(() => {
    const handlePointerDownOutside = (e: globalThis.PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-game-card]")) {
        setActiveGameId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveGameId(null);
    };
    window.addEventListener("pointerdown", handlePointerDownOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDownOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground px-5 py-10 flex flex-col">
      <Header />
      <div className="flex-1 flex items-center justify-center max-w-6xl mx-auto w-full mt-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
          {games.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              isOpen={activeGameId === g.id}
              onSelect={(id) => setActiveGameId(id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default TryWeb;
