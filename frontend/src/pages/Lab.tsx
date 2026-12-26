import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Gamepad2 } from "lucide-react";
import { Header } from "../components/Header";
import { listGames } from "../components/modules/gameLoader";
import type { ModuleGameConfig } from "../components/modules/gameTypes";

function GameCard({
  game,
  isOpen,
  onSelect,
}: {
  game: ModuleGameConfig;
  isOpen: boolean;
  onSelect: (gameId: string) => void;
}) {
  const imitationHref = `/lab/immitation?game=${encodeURIComponent(game.id)}`;
  const reinforcementHref = `/lab/reinforcement?game=${encodeURIComponent(game.id)}`;
  const suppressNextTouchNavRef = useRef(false);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" && !isOpen) {
      suppressNextTouchNavRef.current = true;
      onSelect(game.id);
    } else {
      suppressNextTouchNavRef.current = false;
    }
  };

  const handleOptionClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (suppressNextTouchNavRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextTouchNavRef.current = false;
      return;
    }
    e.stopPropagation();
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
      className="tracking-widest group w-full border-2 border-border rounded-xl text-card-foreground p-1 transition-all cursor-pointer"
    >
      <div className="relative overflow-hidden bg-card rounded-xl shadow-sm px-6 py-12 flex flex-col items-center justify-center gap-5 min-h-56">
        {game.thumbnail ? (
          <img src={game.thumbnail} className="h-24 w-24 object-contain" alt={game.name} />
        ) : (
          <Gamepad2 className="h-20 w-20 text-muted-foreground" />
        )}
        <div
          style={{ fontFamily: "'Press Start 2P', monospace" }}
          className="font-bold text-foreground whitespace-nowrap text-center"
        >
          {game.name}
        </div>

        <div
          className={`absolute inset-0 grid grid-cols-2 transition-opacity duration-200 group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto ${
            isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
          }`}
        >
          <Link
            to={imitationHref}
            onClick={handleOptionClick}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
            className="flex items-center justify-center bg-black/60 hover:bg-black/75 text-white text-[10px] sm:text-[10px] tracking-widest transition-colors cursor-pointer select-none px-2 text-center border-black/75"
          >
            IMMITATION
          </Link>
          <Link
            to={reinforcementHref}
            onClick={handleOptionClick}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
            className="flex items-center justify-center bg-black/60 hover:bg-black/75 text-white text-[10px] sm:text-[10px] tracking-widest transition-colors cursor-pointer select-none px-2 text-center"
          >
            REINFORCEMENT
          </Link>
        </div>
      </div>
    </div>
  );
}

export function Lab() {
  const games = listGames();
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
    <div className="min-h-screen bg-background text-foreground p-2 sm:px-5 sm:py-10 flex flex-col">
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

export default Lab;
