import { Link } from "react-router";
import { ArrowRight, BrainCircuit, Cpu, FlaskConical, Gamepad2, Layers, Trophy } from "lucide-react";
import Header from "../components/Header";
import { HeroDinoPreview } from "../components/landing/HeroDinoPreview";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Engineer Features & States",
    description:
      "Compose live expressions over game observations like obstacle distance, speed, and time-to-impact.",
  },
  {
    step: "02",
    title: "Train in WASM or Export ONNX",
    description:
      "Record human runs for supervised classifiers or shape event-driven rewards for RL agents.",
  },
  {
    step: "03",
    title: "Inspect & Benchmark",
    description:
      "Watch autonomous gameplay at 1x or fast-forward speed, inspect model decisions, and tackle challenges.",
  },
] as const;

const MODELS_SHOWCASE = [
  {
    id: "decision-tree",
    name: "Decision Tree",
    category: "Imitation · ONNX",
    summary: "Interpretable CART splits over engineered gameplay features.",
    href: "/lab/immitation?game=t-rex&model=decision-tree",
  },
  {
    id: "random-forest",
    name: "Random Forest",
    category: "Imitation · ONNX",
    summary: "Bagged tree ensemble for resilient action classification.",
    href: "/lab/immitation?game=t-rex&model=random-forest",
  },
  {
    id: "q-learning",
    name: "Q-Learning",
    category: "Reinforcement · WASM",
    summary: "Tabular multi-step RL over discretized game state buckets.",
    href: "/lab/reinforcement?game=t-rex&model=q-learning",
  },
  {
    id: "dqn",
    name: "Deep Q-Network",
    category: "Reinforcement · WASM/ONNX",
    summary: "Neural Q-value approximation with experience replay & target sync.",
    href: "/lab/reinforcement?game=t-rex&model=dqn",
  },
] as const;

export function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col selection:bg-primary selection:text-primary-foreground">
      {/* Top Navigation */}
      <div className="px-4 pt-5 sm:pt-8">
        <Header />
      </div>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-5xl mx-auto px-4 pt-12 pb-16 sm:pt-16 sm:pb-20">
          <div className="flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-card border border-border text-xs font-medium text-muted-foreground shadow-2xs">
              <Cpu className="size-3.5 text-foreground" />
              <span>Rust WASM Engines · ONNX Runtime Web</span>
            </div>

            <h1 className="mt-7 space-y-2">
              <span
                className="block text-sm sm:text-base text-muted-foreground tracking-wider"
                style={{ fontFamily: "'Press Start 2P', monospace" }}
              >
                How to train your
              </span>
              <span
                className="block text-3xl sm:text-5xl text-foreground tracking-wide"
                style={{ fontFamily: "'Press Start 2P', monospace" }}
              >
                Dinosaur
              </span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
              An interactive machine learning playground where games become live
              environments. Record demonstrations, craft reward policies, and
              watch your models learn to survive.
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/lab"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity shadow-sm"
              >
                <Gamepad2 className="size-4" />
                <span>Open Lab</span>
                <ArrowRight className="size-4" />
              </Link>

              <Link
                to="/challenge/1"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-card text-foreground border border-border text-sm font-medium hover:bg-muted transition-colors shadow-2xs"
              >
                <Trophy className="size-4 text-muted-foreground" />
                <span>Try T-Rex Challenge</span>
              </Link>

              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-card/60 transition-colors"
              >
                <span>Dashboard</span>
              </Link>
            </div>
          </div>

          {/* Live Interactive Preview */}
          <div className="mt-12">
            <HeroDinoPreview />
          </div>
        </section>

        {/* Two Learning Paradigms */}
        <section className="max-w-5xl mx-auto px-4 pb-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-2xs">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
                  <Layers className="size-4 text-foreground" />
                  <span>Supervised · Imitation Learning</span>
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-foreground">
                  Learn from your own gameplay
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Play a few runs yourself, transform raw game observations into
                  predictive features, and train Decision Tree or Random Forest
                  classifiers exported directly to ONNX.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/lab/immitation?game=t-rex"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  <span>Launch Imitation Lab</span>
                  <ArrowRight className="size-3.5" />
                </Link>
                <Link
                  to="/challenge/1"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border bg-background text-foreground text-xs font-medium hover:bg-muted transition-colors"
                >
                  <span>Solve Imitation Challenge</span>
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-2xs">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
                  <BrainCircuit className="size-4 text-foreground" />
                  <span>Autonomous · Reinforcement Learning</span>
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-foreground">
                  Train agents through trial and reward
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Build discrete buckets or numeric state vectors, define custom
                  reward signals, and run thousands of accelerated episodes in
                  WASM while inspecting live Q-values.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/lab/reinforcement?game=t-rex"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  <span>Launch RL Lab</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="max-w-5xl mx-auto px-4 pb-16">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground mb-6">
              <FlaskConical className="size-4 text-foreground" />
              <span>Workflow</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
              {WORKFLOW_STEPS.map((item) => (
                <div key={item.step} className="space-y-2">
                  <span className="inline-block font-mono text-xs font-semibold text-muted-foreground">
                    {item.step}
                  </span>
                  <h3 className="text-base font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Built-in Models Grid */}
        <section className="max-w-5xl mx-auto px-4 pb-20">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Built-in Models
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Jump straight into the lab with any supported algorithm.
              </p>
            </div>
            <Link
              to="/lab"
              className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition-colors shrink-0"
            >
              <span>All games</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {MODELS_SHOWCASE.map((model) => (
              <Link
                key={model.id}
                to={model.href}
                className="group rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-3 hover:border-ring transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono text-muted-foreground">
                    {model.category}
                  </div>
                  <div className="text-sm font-semibold text-foreground flex items-center justify-between gap-2">
                    <span>{model.name}</span>
                    <ArrowRight className="size-3.5 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-foreground transition-all" />
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {model.summary}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card/60">
        <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Logo" className="h-6 w-auto opacity-75" />
            <span className="font-medium text-foreground">Dino ML Visualizer</span>
          </div>

          <nav className="flex items-center gap-5">
            <Link to="/lab" className="hover:text-foreground transition-colors">
              Lab
            </Link>
            <Link to="/challenge/1" className="hover:text-foreground transition-colors">
              Challenges
            </Link>
            <Link to="/dashboard" className="hover:text-foreground transition-colors">
              Dashboard
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export default Home;
