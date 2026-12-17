import sys
from pathlib import Path

DRIVER_DIR = Path(__file__).resolve().parent
if str(DRIVER_DIR) not in sys.path:
    sys.path.insert(0, str(DRIVER_DIR))

from core.cli import handle_play, handle_record, handle_train
from database.session import init_local_db


def main() -> None:
    init_local_db()
    intro = """
-------------------------------------------------
  DINO-ML BOT & DRIVER ORCHESTRATOR
  [1] Watch: Record human gameplay via local CDP
  [2] Train: Fit decision tree or random forest
  [3] Play:  Bot autoplay via local CDP
  [q] Exit
-------------------------------------------------
"""
    while True:
        print(intro)
        choice = input("Select [1-3, q]: ").strip().lower()
        if choice == "1":
            handle_record()
        elif choice == "2":
            handle_train()
        elif choice == "3":
            handle_play()
        elif choice in ["q", "quit", "exit"]:
            print("Exiting.")
            sys.exit(0)
        else:
            print("Invalid selection.")


if __name__ == "__main__":
    main()
