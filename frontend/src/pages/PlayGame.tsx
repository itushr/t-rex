import { Suspense } from "react";
import { getGameDefinition } from "../constants/games";
import { GameNotFound } from "../components/GameNotFound";

export interface PlayGameProps {
  gameId?: string;
}

export function PlayGame({ gameId }: PlayGameProps) {
  const def = gameId ? getGameDefinition(gameId) : undefined;

  if (!def) return <GameNotFound />;
  const GameComponent = def.gameComponent;

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden select-none bg-background flex flex-col items-center justify-center">
      <Suspense fallback={<div className="text-muted-foreground text-xs">Loading game...</div>}>
        {GameComponent && (
          <GameComponent
            interactive={true}
            soundEnabled={false}
          />
        )}
      </Suspense>
    </div>
  );
}

export default PlayGame;
