import { Link } from "react-router";

export function Header2() {
  return (
    <header className="bg-card w-full mx-auto max-w-3xl h-14 rounded-[7px] [corner-shape:scoop] border border-border px-5 flex items-center justify-between shadow-sm">
      <Link
        to="/dashboard/local"
        className="flex items-center gap-2.5 font-bold text-sm tracking-tight hover:opacity-85 transition-opacity"
      >
        <img src="/logo.png" className="w-13 opacity-70" alt="Logo" />
      </Link>

      <nav className="flex items-center gap-5 sm:gap-6">
        <a
          href="#"
          onClick={(e) => e.preventDefault()}
          className="text-xs sm:text-sm font-medium transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
        >
          Gameplays
        </a>
        <a
          href="#"
          onClick={(e) => e.preventDefault()}
          className="text-xs sm:text-sm font-medium transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
        >
          Models
        </a>
        <a
          href="#"
          onClick={(e) => e.preventDefault()}
          className="text-xs sm:text-sm font-medium transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
        >
          Autoplays
        </a>
      </nav>
    </header>
  );
}

export default Header2;
