"""Run an extracted player on a private X server in a minimal Linux root.

Invoke via topdown-progress-input.py. Bind only runtime libraries, loader,
X11 data/socket and the extracted game. No host home, engine editor, system
fonts, Cargo, network, Studio tree or author project is mounted.
"""
import os
import re
import sys
from pathlib import Path

game = Path(sys.argv[1]).resolve(strict=True)
language = sys.argv[2]
display = os.environ["DISPLAY"]
if not re.fullmatch(r":\d+", display) or language not in ("zh_CN", "ja", "en"):
    raise ValueError("Expected a private X display and an explicit test locale")
socket = "/tmp/.X11-unix/X" + display[1:]
args = ["bwrap", "--unshare-all", "--die-with-parent", "--new-session", "--clearenv",
        "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp", "--dir", "/home/player",
        "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
        "--ro-bind", "/lib64/ld-linux-x86-64.so.2", "/usr/lib64/ld-linux-x86-64.so.2",
        "--ro-bind", "/bin/dash", "/bin/sh", "--ro-bind", "/usr/bin/xdg-user-dir", "/usr/bin/xdg-user-dir",
        "--ro-bind", "/etc/fonts/fonts.conf", "/etc/fonts/fonts.conf",
        "--ro-bind", socket, socket, "--ro-bind", str(game), "/game", "--chdir", "/game"]
for path in ("/usr/lib/x86_64-linux-gnu", "/usr/share/X11", "/usr/share/glvnd", "/usr/share/drirc.d"):
    args.extend(["--ro-bind", path, path])
for name, value in dict(HOME="/home/player", PATH="/usr/bin:/bin", DISPLAY=display, LANG="C.UTF-8",
                        LIBGL_ALWAYS_SOFTWARE="1", LP_NUM_THREADS="2", GALLIUM_DRIVER="llvmpipe").items():
    args.extend(["--setenv", name, value])
args.extend(["--", "/game/game.x86_64", "--display-driver", "x11", "--audio-driver", "Dummy",
             "--language", language])
if language != "en":
    args.extend(["--", "--viento-player-info"])
os.execvp(args[0], args)
