import { Header } from "../components/Header";
import { navigateTo } from "../utils/navigation";

export function NotFound() {
  return (
    <div className="min-h-screen bg-background text-foreground px-5 py-10 flex flex-col">
      <Header />
      <div className="flex-1 flex flex-col items-center justify-center gap-6 text-center">
        <div
          style={{ fontFamily: "'Press Start 2P', monospace" }}
          className="text-4xl sm:text-5xl text-foreground"
        >
          404
        </div>
        <p className="text-sm text-muted-foreground">
          Page not found. Pick a game to play or explore in the browser.
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigateTo("/")}
            className="px-5 py-2 rounded-full border border-border bg-card text-foreground text-xs font-medium hover:bg-muted/50 transition-colors cursor-pointer"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => navigateTo("/try-web")}
            className="px-5 py-2 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            Try Web
          </button>
        </div>
      </div>
    </div>
  );
}

export default NotFound;
