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
        <p
          style={{ fontFamily: "'Press Start 2P', monospace" }}
          className="text-sm text-muted-foreground uppercase tracking-widest"
        >
          Page not found
        </p>
      </div>
    </div>
  );
}

export default NotFound;
