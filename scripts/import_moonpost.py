"""Import only the standard dart2js + CanvasKit web release. No source maps."""
from pathlib import Path
import shutil
import sys

root = Path(__file__).resolve().parents[1]
src = Path(sys.argv[1]).resolve()
dest = root / "moonpost"
if '<base href="/moonpost/">' not in (src / "index.html").read_text():
    raise SystemExit("Build with --base-href=/moonpost/")
paths = sorted(p.relative_to(src) for p in src.rglob("*") if p.is_file()
               and not p.name.startswith(".") and not p.name.endswith((".map", ".symbols"))
               and ("canvaskit" not in p.relative_to(src).parts
                    or p.name in ("canvaskit.js", "canvaskit.wasm")))
for rel in paths:
    if (src / rel).is_symlink():
        raise ValueError(rel)
    (dest / rel).parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(src / rel, dest / rel)
shutil.copyfile(src / "icons/Icon-512.png",root / "img/portfolio/moonpost.png")
print(f"Staged {len(paths)} web files. Check the diff for obsolete assets.")
