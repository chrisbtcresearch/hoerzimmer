#!/bin/sh
# One command: parse summaries/*.txt, speak new or changed chapters, write public/library.json.
set -e
cd "$(dirname "$0")/.."

if [ ! -x .venv/bin/python ]; then
  python3 -m venv .venv
fi

if ! .venv/bin/python -c "import edge_tts" >/dev/null 2>&1; then
  .venv/bin/pip install -r scripts/requirements.txt
fi

exec .venv/bin/python scripts/build_library.py "$@"
