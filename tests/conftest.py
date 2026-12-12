"""Load the integration's pure-logic modules without Home Assistant installed.

The package's __init__.py imports Home Assistant, so it is not run: the
package is registered as a bare namespace, and its modules import from it.
"""

from __future__ import annotations

import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PKG = "custom_components.magnolia_energy"

if PKG not in sys.modules:
    parent = types.ModuleType("custom_components")
    parent.__path__ = [str(ROOT / "custom_components")]
    package = types.ModuleType(PKG)
    package.__path__ = [str(ROOT / "custom_components" / "magnolia_energy")]
    sys.modules.setdefault("custom_components", parent)
    sys.modules[PKG] = package
