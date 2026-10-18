"""고장 공방 실행 파일 — 이 폴더 하나에 실행에 필요한 것이 모두 있다.

  python3 run.py --machine wheel --stage 2 --concept pwm --star 2 --n 3 --offline
  python3 run.py --list
  python3 run.py --check examples/wheel-3-10.json
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from forge.cli import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
