"""XTest input drives authored movement; the separate Godot observer only reads."""
import ctypes as c
import json
import pathlib
import subprocess
import sys
import threading
import time

executable, directory, output = sys.argv[1:]
out = pathlib.Path(output)
contract = json.loads((out / 'contract.json').read_text())
p = subprocess.Popen([executable, '--path', directory, 'res://from-blank-collect-observer.tscn'], cwd=directory,
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
lines, samples, actions, stages = [], [], [], []


def consume():
    for line in p.stdout:
        lines.append(line.rstrip())
        if line.startswith('TOPDOWN_SAMPLE:'):
            samples.append(json.loads(line[len('TOPDOWN_SAMPLE:'):]))


thread = threading.Thread(target=consume, daemon=True)
thread.start()
x, xt = c.CDLL('libX11.so.6'), c.CDLL('libXtst.so.6')
x.XOpenDisplay.argtypes = [c.c_char_p]
x.XOpenDisplay.restype = c.c_void_p
x.XDefaultRootWindow.argtypes = [c.c_void_p]
x.XDefaultRootWindow.restype = c.c_ulong
x.XQueryTree.argtypes = [c.c_void_p, c.c_ulong, c.POINTER(c.c_ulong), c.POINTER(c.c_ulong), c.POINTER(c.POINTER(c.c_ulong)), c.POINTER(c.c_uint)]
x.XFetchName.argtypes = [c.c_void_p, c.c_ulong, c.POINTER(c.c_char_p)]
x.XSetInputFocus.argtypes = [c.c_void_p, c.c_ulong, c.c_int, c.c_ulong]
x.XKeysymToKeycode.argtypes = [c.c_void_p, c.c_ulong]
x.XKeysymToKeycode.restype = c.c_ubyte
x.XFlush.argtypes = [c.c_void_p]
x.XSync.argtypes = [c.c_void_p, c.c_int]
x.XFree.argtypes = [c.c_void_p]
x.XCloseDisplay.argtypes = [c.c_void_p]
xt.XTestFakeKeyEvent.argtypes = [c.c_void_p, c.c_uint, c.c_int, c.c_ulong]
d = x.XOpenDisplay(None)
started, held = time.monotonic(), set()


def wait(predicate, label, seconds=12):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if predicate():
            return
        if p.poll() is not None:
            raise AssertionError(label + ': early exit\n' + '\n'.join(lines[-30:]))
        time.sleep(.015)
    raise AssertionError(label + ': timeout ' + repr(samples[-1:]) + '\n' + '\n'.join(lines[-20:]))


def key(symbol, down):
    code = x.XKeysymToKeycode(d, symbol)
    assert code and xt.XTestFakeKeyEvent(d, code, down, 0)
    x.XFlush(d)
    if down:
        held.add(symbol)
    else:
        held.discard(symbol)
    actions.append({'symbol': hex(symbol), 'down': bool(down), 'seconds': round(time.monotonic() - started, 3)})


def tap(symbol):
    key(symbol, 1)
    time.sleep(.09)
    key(symbol, 0)
    time.sleep(.15)


def last():
    return samples[-1]


def actor(identity):
    return last()['actors'][identity]


def position():
    return actor(contract['playerInstanceId'])['position']


def level():
    return samples and last()['sceneId'] == contract['levelSceneId'] and last()['visit'] == 2


def collected():
    if not level():
        return False
    token = actor(contract['tokenInstanceId'])
    return (last()['state'] == contract['collectedState'] and not token['visible']
            and not token['visibleInTree'] and token['monitoring'] is False)


def save_stage(label):
    assert level() and not last()['failed'] and not last()['finished'], last()
    stages.append({'label': label, 'sample': last()})


def move_x(target):
    before = position()[0]
    delta = target - before
    assert abs(delta) > 20, 'Each crossing requires visible movement.'
    key(0xff53 if delta > 0 else 0xff51, 1)
    try:
        wait(lambda: level() and (position()[0] >= target - 3 if delta > 0 else position()[0] <= target + 3),
             'real arrow movement reaches ' + str(target), max(5, abs(delta) / contract['playerSpeed'] + 3))
    finally:
        key(0xff53 if delta > 0 else 0xff51, 0)
    time.sleep(.15)
    assert abs(position()[1] - contract['playerPosition'][1]) < 1, position()
    assert abs(position()[0] - before) > 40, position()


try:
    assert d, 'Isolated display unavailable'
    root, window = x.XDefaultRootWindow(d), 0
    for _ in range(180):
        r, parent, children, count = c.c_ulong(), c.c_ulong(), c.POINTER(c.c_ulong)(), c.c_uint()
        x.XQueryTree(d, root, c.byref(r), c.byref(parent), c.byref(children), c.byref(count))
        for i in range(count.value):
            name = c.c_char_p()
            if x.XFetchName(d, children[i], c.byref(name)) and name.value:
                title = name.value.decode(errors='replace')
                x.XFree(name)
                if contract['assemblyTitle'] in title:
                    window = children[i]
                    break
        if children:
            x.XFree(children)
        if window:
            break
        time.sleep(.05)
    assert window, 'Native generated project window unavailable'
    x.XSetInputFocus(d, window, 1, 0)
    x.XSync(d, 0)
    wait(lambda: samples and last()['sceneId'] == contract['startSceneId'] and last()['visit'] == 1 and last()['focused'], 'Start focused')
    assert last()['state'] == {}, last()['state']
    stages.append({'label': 'start', 'sample': last()})
    wait(lambda: len(list((out / 'frames').glob('*.png'))) >= 1, 'Start rendered capture')
    tap(0xff0d)
    wait(lambda: level() and last()['state'] == contract['initialState'], 'Enter initializes Level')
    wait(lambda: any(h['text'] == 'Health: 3' and h['visible'] for h in last()['hudTexts'])
         and any(h['text'] == 'Score: 0' and h['visible'] for h in last()['hudTexts']), 'Initial live HUD')
    player, token = actor(contract['playerInstanceId']), actor(contract['tokenInstanceId'])
    assert player['nativeClass'] == 'CharacterBody2D' and token['nativeClass'] == 'Area2D', last()
    assert token['visible'] and token['monitoring'], token
    assert all(abs(actual - expected) < 1 for actual, expected in zip(position(), contract['playerPosition'])), position()
    save_stage('level-initialized')
    wait(lambda: len(list((out / 'frames').glob('*.png'))) >= 2, 'Initial Level rendered capture')
    move_x(contract['rightTarget'])
    wait(collected, 'Sensor entry increments score, opens state and consumes token')
    wait(lambda: any(h['text'] == 'Score: 1' and h['visible'] for h in last()['hudTexts']), 'Collected live HUD')
    save_stage('collected-crossed-right')
    assert position()[0] > contract['tokenPosition'][0] + 40, position()
    wait(lambda: len(list((out / 'frames').glob('*.png'))) >= 3, 'Collected Level rendered capture')
    move_x(contract['playerPosition'][0])
    assert collected() and position()[0] < contract['tokenPosition'][0] - 40, last()
    save_stage('returned-left')
    move_x(contract['rightTarget'])
    assert collected() and position()[0] > contract['tokenPosition'][0] + 40, last()
    save_stage('crossed-consumed-again')
    assert actor(contract['tokenInstanceId'])['position'] == contract['tokenPosition'], actor(contract['tokenInstanceId'])
    tap(0xff1b)
    assert p.wait(timeout=10) == 0
    thread.join(timeout=2)
    assert not any('SCRIPT ERROR:' in line or 'ERROR:' in line or 'TOPDOWN_OBSERVER_ERROR:' in line for line in lines), '\n'.join(lines)
    result = {'ok': True, 'scope': 'Real Godot window; XTest Enter/right/left/right/Escape; observer reads only.',
              'contract': contract, 'stages': stages, 'samples': samples, 'actions': actions, 'exitCode': p.returncode}
    (out / 'keyboard.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'ok': True, 'stages': len(stages), 'samples': len(samples), 'actions': len(actions), 'exitCode': p.returncode}))
finally:
    if d:
        for symbol in list(held):
            code = x.XKeysymToKeycode(d, symbol)
            if code:
                xt.XTestFakeKeyEvent(d, code, 0, 0)
        x.XSync(d, 0)
        x.XCloseDisplay(d)
    if p.poll() is None:
        p.terminate()
        try:
            p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
    thread.join(timeout=2)
    (out / 'window-output.log').write_text('\n'.join(lines) + '\n')
