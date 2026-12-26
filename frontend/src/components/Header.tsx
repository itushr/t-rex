import { Link, useLocation } from "react-router";

export function Header() {
  const { pathname: path } = useLocation();

  return (
    <header className="bg-card w-full mx-auto max-w-3xl h-14 rounded-[7px] [corner-shape:scoop] border border-border pl-2 pr-5 flex items-center justify-between shadow-sm">
      <Link
        to="/"
        className="flex items-center gap-2.5 font-bold tracking-tight hover:opacity-85 transition-opacity"
      >
        <img src="/logo.png" className="w-13 opacity-70" alt="Logo" />
      </Link>

      <nav className="flex items-center gap-5 sm:gap-6">
        <Link
          to="/lab"
          className={`text-xs sm:text-sm font-medium transition-colors hover:text-foreground ${
            path.startsWith("/lab") ? "text-foreground font-semibold" : "text-muted-foreground"
          }`}
        >
          Lab
        </Link>
        <Link
          to="/challenges"
          className={`text-xs sm:text-sm font-medium transition-colors hover:text-foreground ${
            path.startsWith("/challenges") ? "text-foreground font-semibold" : "text-muted-foreground"
          }`}
        >
          Challenges
        </Link>
        <Link
          to="/dashboard"
          className={`text-xs sm:text-sm font-medium transition-colors hover:text-foreground ${
            path.startsWith("/dashboard") ? "text-foreground font-semibold" : "text-muted-foreground"
          }`}
        >
          Dashboard
        </Link>
      </nav>
    </header>
  );
}

export default Header;
