#!/usr/bin/env sh
# Activates repo git hooks (core.hooksPath) in root and every submodule that ships tools/git-hooks/, and makes
# runit-esp/.venv: the Python of its hooks and descriptor tools (runit-esp/tools/find-python.sh). Safe to run again.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"

for rel in . runit-esp runit-app; do
  dir="$ROOT/$rel"
  if [ -d "$dir/tools/git-hooks" ]; then
    for h in pre-commit pre-push; do
      [ -f "$dir/tools/git-hooks/$h" ] && chmod +x "$dir/tools/git-hooks/$h"
    done
    git -C "$dir" config core.hooksPath tools/git-hooks
    echo "Enabled hooks in $rel -> tools/git-hooks"
  fi
done

ESP="$ROOT/runit-esp"
REQUIREMENTS="$ESP/tools/descriptors/requirements.txt"
if [ -f "$REQUIREMENTS" ]; then
  if [ ! -x "$ESP/.venv/bin/python" ] && [ ! -x "$ESP/.venv/Scripts/python.exe" ]; then
    for py in python3 python; do
      # 3.9: the host tests need it (runit-esp/tests/host/README.md)
      if "$py" -c "import sys; sys.exit(sys.version_info < (3, 9))" >/dev/null 2>&1; then
        "$py" -m venv "$ESP/.venv"
        break
      fi
    done
  fi
  PY="$ESP/.venv/bin/python"
  [ -x "$PY" ] || PY="$ESP/.venv/Scripts/python.exe"
  if [ ! -x "$PY" ]; then
    echo "runit-esp/.venv was not made: Python 3.9+ with venv is needed (python3 or python)" >&2
    exit 1
  fi
  "$PY" -m pip install --quiet --disable-pip-version-check -r "$REQUIREMENTS"
  echo "Python of runit-esp -> runit-esp/.venv"
fi
