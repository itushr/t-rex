import { MouseEvent } from "react";
import { Header } from "../components/Header";
import { SUPPORTED_GAMES, GameDefinition } from "../constants/games";
import { navigateTo } from "../utils/navigation";

function handleSpaNavigation(e: MouseEvent<HTMLAnchorElement>, href: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  navigateTo(href);
}

function GameCard({ game }: { game: GameDefinition }) {
  const imitationHref = `/try-web/immitation/${game.id}`;
  const reinforcementHref = `/try-web/reinforcement/${game.id}`;

  return (
    <div className="group w-full border-2 border-border rounded-xl text-card-foreground p-1 transition-all">
      <div className="relative overflow-hidden bg-card rounded-xl shadow-sm px-6 py-12 flex group flex-col items-center justify-center gap-5 min-h-56">
        <img src={game.thumbnail} className="group-hover:opacity-50 h-24 w-24 object-contain" alt={game.name} />
        <div
          style={{ fontFamily: "'Press Start 2P', monospace" }}
          className="group-hover:opacity-50 text-sm sm:text-base font-bold text-foreground whitespace-nowrap text-center"
        >
          {game.name}
        </div>

        <div className="absolute inset-0 grid grid-cols-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-200">
          <a
            href={imitationHref}
            onClick={(e) => handleSpaNavigation(e, imitationHref)}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
            className="flex items-center justify-center bg-red-600/65 tracking-widest text-white text-sm sm:text-sm font-bold transition-colors cursor-pointer select-none px-2 text-center"
          >
            IMMITATE
          </a>
          <a
            href={reinforcementHref}
            onClick={(e) => handleSpaNavigation(e, reinforcementHref)}
            style={{ fontFamily: "'Press Start 2P', monospace" }}
            className="flex items-center justify-center bg-blue-600/65 tracking-widest text-white text-sm sm:text-sm font-bold transition-colors cursor-pointer select-none px-2 text-center"
          >
            REINFORCE
          </a>
        </div>
      </div>
    </div>
  );
}

export function TryWeb() {
  const games = SUPPORTED_GAMES.filter((g) => g.isAvailable);

  return (
    <div className="min-h-screen bg-background text-foreground px-5 py-10 flex flex-col">
      <Header />
      <div className="flex-1 flex items-center justify-center max-w-6xl mx-auto w-full mt-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
          {games.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default TryWeb;
