"""Drive one ordinary hosted Godot window on a private Xvfb display.

Pass the CLI and its arguments after the script name. Each stdin line is one
JSON action (key or chord + ms, wait, capture, or finish). Only protocol records go to
stdout. The final record contains the CLI's original stdout and stderr.
"""
import ctypes as c
import json
import os
from pathlib import Path
import re
import select
import signal
import subprocess
import sys
import tempfile
import time


def emit(**record):
    print(json.dumps(record, ensure_ascii=False), flush=True)


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def private_display(server):
    if not select.select([server.stdout], [], [], 10)[0]:
        raise RuntimeError("Xvfb did not announce a display")
    number = server.stdout.readline().strip()
    if not number.isdigit() or server.poll() is not None:
        raise RuntimeError("Xvfb failed to initialize")
    env = dict(os.environ, DISPLAY=":" + number.decode("ascii"), XDG_SESSION_TYPE="x11",
               LIBGL_ALWAYS_SOFTWARE="1", LC_ALL="C")
    for name in ("WAYLAND_DISPLAY", "WAYLAND_SOCKET", "XAUTHORITY"):
        env.pop(name, None)
    return env


def window_info(env, *args):
    result = subprocess.run(["xwininfo", *args], env=env, text=True, capture_output=True, timeout=3)
    return result.stdout if result.returncode == 0 else ""


def wait_for_window(process, env):
    title = env.get("VIENTO_PROGRESS_WINDOW_TITLE", "Crystal Courtyard")
    deadline = time.monotonic() + 30
    while process.poll() is None:
        if time.monotonic() > deadline:
            raise RuntimeError(f"No mapped game window titled {title!r}")
        for line in window_info(env, "-root", "-tree").splitlines():
            candidate = re.match(r'\s*(0x[0-9a-fA-F]+) "([^"]+)"', line)
            if candidate and title in candidate[2]:
                window = candidate[1]
                if "Map State: IsViewable" in window_info(env, "-id", window):
                    return window
        time.sleep(.05)
    return None


def capture(env, window, name):
    from PIL import ImageGrab

    path = Path(name)
    if path.suffix != ".png" or not path.is_absolute() or not path.resolve().is_relative_to("/tmp"):
        raise ValueError("Use a new PNG file in an isolated /tmp directory")
    info = window_info(env, "-id", window)

    def field(label):
        return int(re.search(re.escape(label) + r":\s+(-?\d+)", info)[1])

    left, top = field("Absolute upper-left X"), field("Absolute upper-left Y")
    bounds = (left, top, left + field("Width"), top + field("Height"))
    # The explicit X display also prevents desktop screenshot fallback.
    image = ImageGrab.grab(bbox=bounds, xdisplay=env["DISPLAY"])
    with path.open("xb") as target:
        image.save(target, format="PNG")


def actions(process):
    buffer = b""
    while process.poll() is None:
        if b"\n" not in buffer:
            if not select.select([sys.stdin], [], [], .1)[0]:
                continue
            chunk = os.read(sys.stdin.fileno(), 4096)
            if not chunk:
                return
            buffer += chunk
            continue
        line, buffer = buffer.split(b"\n", 1)
        yield json.loads(line)


def delay(ms):
    if type(ms) is not int or not 0 <= ms <= 60000:
        raise ValueError("Action duration must be an integer in 0..60000 ms")
    time.sleep(ms / 1000)


def drive(process, env, window, sequence=None):
    x = c.CDLL("libX11.so.6")
    xt = c.CDLL("libXtst.so.6")
    x.XOpenDisplay.argtypes = [c.c_char_p]
    x.XOpenDisplay.restype = c.c_void_p
    x.XSetInputFocus.argtypes = [c.c_void_p, c.c_ulong, c.c_int, c.c_ulong]
    x.XGetInputFocus.argtypes = [c.c_void_p, c.POINTER(c.c_ulong), c.POINTER(c.c_int)]
    x.XStringToKeysym.argtypes = [c.c_char_p]
    x.XStringToKeysym.restype = c.c_ulong
    x.XKeysymToKeycode.argtypes = [c.c_void_p, c.c_ulong]
    x.XKeysymToKeycode.restype = c.c_ubyte
    x.XSync.argtypes = [c.c_void_p, c.c_int]
    x.XCloseDisplay.argtypes = [c.c_void_p]
    xt.XTestFakeKeyEvent.argtypes = [c.c_void_p, c.c_uint, c.c_int, c.c_ulong]
    display = x.XOpenDisplay(env["DISPLAY"].encode("ascii"))
    if not display:
        raise RuntimeError("Cannot open private X display")
    target = int(window, 16)

    def check_focus():
        focus, revert = c.c_ulong(), c.c_int()
        x.XGetInputFocus(display, c.byref(focus), c.byref(revert))
        if focus.value != target:
            raise RuntimeError("The game lost input focus")

    def key(code, pressed):
        if not code or not xt.XTestFakeKeyEvent(display, code, int(pressed), 0):
            raise RuntimeError("XTest key event failed")
        x.XSync(display, 0)

    try:
        x.XSetInputFocus(display, target, 1, 0)
        x.XSync(display, 0)
        time.sleep(1)
        if process.poll() is not None:
            return
        check_focus()
        emit(ready=True)
        for action in actions(process) if sequence is None else sequence:
            if action == {"finish": True}:
                process.wait(timeout=30)
                return
            if set(action) in ({"key", "ms"}, {"chord", "ms"}):
                check_focus()
                names = action["chord"] if "chord" in action else [action["key"]]
                if not isinstance(names, list) or not 1 <= len(names) <= 4:
                    raise ValueError("Expected one to four simultaneous keys")
                pressed = []
                try:
                    for name in names:
                        symbol = x.XStringToKeysym(name.encode("ascii"))
                        code = x.XKeysymToKeycode(display, symbol)
                        key(code, True)
                        pressed.append(code)
                    delay(action["ms"])
                finally:
                    for code in reversed(pressed):
                        key(code, False)
            elif set(action) == {"wait"}:
                delay(action["wait"])
            elif set(action) == {"capture"}:
                check_focus()
                capture(env, window, action["capture"])
            else:
                raise ValueError("Expected key or chord + ms, wait, capture, or finish")
            time.sleep(.15)
            emit(done=True)
    finally:
        x.XCloseDisplay(display)


def main():
    if len(sys.argv) < 2:
        raise SystemExit("Pass the project run command and its arguments")
    server = subprocess.Popen(["Xvfb", "-displayfd", "1", "-noreset", "-nolisten", "tcp",
                               "-screen", "0", "1280x800x24"], stdout=subprocess.PIPE)
    try:
        env = private_display(server)
        if sys.argv[1:] == ["--playtest"]:
            # The editor launches one window. Wait for its run command, then
            # stream actions so the caller can respond to live observations.
            emit(display=env["DISPLAY"])
            if sys.stdin.readline().strip() != "start":
                return
            window = wait_for_window(server, env)
            if not window:
                raise RuntimeError("Private display exited before playtest")
            drive(server, env, window)
            return
        if sys.argv[1:] == ["--editor"]:
            # The editor service owns the game process. Accept one complete
            # input sequence per launch, only on this private display.
            emit(display=env["DISPLAY"])
            for line in sys.stdin:
                sequence = json.loads(line)
                if not isinstance(sequence, list) or sequence[-1:] != [{"finish": True}]:
                    raise ValueError("Expected one complete window sequence")
                window = wait_for_window(server, env)
                if not window:
                    raise RuntimeError("Private display exited before preview")
                drive(server, env, window, sequence[:-1])
                emit(session=True)
            return
        # File-backed capture prevents long run records from filling a pipe.
        with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
            process = subprocess.Popen(sys.argv[1:], stdin=subprocess.DEVNULL, stdout=out, stderr=err, env=env)
            try:
                window = wait_for_window(process, env)
                if window:
                    drive(process, env, window)
            finally:
                stop(process)
                out.seek(0)
                err.seek(0)
                emit(exit=process.returncode, stdout=out.read().decode(errors="replace"),
                     stderr=err.read().decode(errors="replace"))
    finally:
        stop(server)


def interrupted(_signum, _frame):
    raise KeyboardInterrupt


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, interrupted)
    main()
