"""Chrome bot driver: CDP websocket bridge, recording, ML training, and autoplay."""

import sys
from pathlib import Path

_DRIVER_DIR = str(Path(__file__).resolve().parent)
if _DRIVER_DIR not in sys.path:
    sys.path.insert(0, _DRIVER_DIR)

from core.autoplay import run_autoplay
from core.browser import open_dino_tab
from core.cdp import CDPClient
from core.recorder import record_gameplay

__all__ = ["CDPClient", "open_dino_tab", "record_gameplay", "run_autoplay"]
