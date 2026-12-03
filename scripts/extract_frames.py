"""Cut the broadcast clock out of the highlight, twice a second.

Two crops: the main clock, and the stoppage-time box that appears under it.
Coordinates are for the 1920x1080 source and were read off a single frame.

    python scripts/extract_frames.py [video]
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FPS = 2
CROPS = {  # name: (w, h, x, y)
    "clock": (148, 40, 97, 58),
    "added": (92, 36, 98, 101),
}


def main() -> None:
    video = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "wc2022.mp4"
    out = ROOT / ".cache" / "frames"
    for name, (w, h, x, y) in CROPS.items():
        folder = out / name
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        vf = f"fps={FPS}:round=down,crop={w}:{h}:{x}:{y},scale=iw*3:ih*3:flags=lanczos"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(video), "-vf", vf, str(folder / "%05d.png")],
            check=True,
        )
        print(name, len(list(folder.glob("*.png"))), "frames")


if __name__ == "__main__":
    main()
