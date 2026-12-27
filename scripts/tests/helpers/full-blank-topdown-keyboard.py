"""Dynamically identified UI-authored game; XTest input, read-only observer."""
import ctypes as c
import json
import pathlib
import subprocess
import sys
import threading
import time

executable, directory, output = sys.argv[1:]
flow = json.loads((pathlib.Path(directory)/'topdown-flow.json').read_text())
out = pathlib.Path(output)
out.mkdir(parents=True, exist_ok=True)
lines, samples, actions, stages = [], [], [], []
def consume():
    for line in p.stdout:
        lines.append(line.rstrip())
        if line.startswith('TOPDOWN_FLOW_SAMPLE:'):
            samples.append(json.loads(line[len('TOPDOWN_FLOW_SAMPLE:'):]))
thread = threading.Thread(target=consume, daemon=True)
x = c.CDLL('libX11.so.6')
xt = c.CDLL('libXtst.so.6')
x.XOpenDisplay.argtypes = [c.c_char_p]
x.XOpenDisplay.restype = c.c_void_p
x.XDefaultRootWindow.argtypes = [c.c_void_p]
x.XDefaultRootWindow.restype = c.c_ulong
x.XQueryTree.argtypes = [c.c_void_p,c.c_ulong,c.POINTER(c.c_ulong),c.POINTER(c.c_ulong),c.POINTER(c.POINTER(c.c_ulong)),c.POINTER(c.c_uint)]
x.XFetchName.argtypes = [c.c_void_p,c.c_ulong,c.POINTER(c.c_char_p)]
x.XSetInputFocus.argtypes = [c.c_void_p,c.c_ulong,c.c_int,c.c_ulong]
x.XKeysymToKeycode.argtypes = [c.c_void_p,c.c_ulong]
x.XKeysymToKeycode.restype = c.c_ubyte
x.XFlush.argtypes = [c.c_void_p]
x.XSync.argtypes = [c.c_void_p,c.c_int]
x.XFree.argtypes = [c.c_void_p]
x.XGrabServer.argtypes = [c.c_void_p]
x.XUngrabServer.argtypes = [c.c_void_p]
x.XCreateSimpleWindow.argtypes = [c.c_void_p,c.c_ulong,c.c_int,c.c_int,c.c_uint,c.c_uint,c.c_uint,c.c_ulong,c.c_ulong]
x.XCreateSimpleWindow.restype = c.c_ulong
x.XMapWindow.argtypes = [c.c_void_p,c.c_ulong]
x.XDestroyWindow.argtypes = [c.c_void_p,c.c_ulong]
xt.XTestFakeKeyEvent.argtypes = [c.c_void_p,c.c_uint,c.c_int,c.c_ulong]
xt.XTestFakeMotionEvent.argtypes = [c.c_void_p,c.c_int,c.c_int,c.c_int,c.c_ulong]
xt.XTestFakeButtonEvent.argtypes = [c.c_void_p,c.c_uint,c.c_int,c.c_ulong]
x.XTranslateCoordinates.argtypes = [c.c_void_p,c.c_ulong,c.c_ulong,c.c_int,c.c_int,c.POINTER(c.c_int),c.POINTER(c.c_int),c.POINTER(c.c_ulong)]
x.XInternAtom.argtypes = [c.c_void_p,c.c_char_p,c.c_int]
x.XInternAtom.restype = c.c_ulong
x.XSendEvent.argtypes = [c.c_void_p,c.c_ulong,c.c_int,c.c_long,c.c_void_p]
x.XGetWMProtocols.argtypes = [c.c_void_p,c.c_ulong,c.POINTER(c.POINTER(c.c_ulong)),c.POINTER(c.c_int)]
class ClientData(c.Union):
    _fields_ = [('b',c.c_char*20),('s',c.c_short*10),('l',c.c_long*5)]
class ClientMessage(c.Structure):
    _fields_ = [('type',c.c_int),('serial',c.c_ulong),('send_event',c.c_int),('display',c.c_void_p),('window',c.c_ulong),('message_type',c.c_ulong),('format',c.c_int),('data',ClientData)]
class XEvent(c.Union):
    _fields_ = [('client',ClientMessage),('pad',c.c_long*24)]
d = x.XOpenDisplay(None)
assert d, 'isolated X display unavailable'
# An ordinary window manager pre-registers ICCCM protocol atoms. Bare Xvfb
# has none; register them before Godot opens its display, keeping this client
# alive so the server does not reset its atom table between initialization.
# Closing still sends the real WM_DELETE_WINDOW ClientMessage to the window.
assert x.XInternAtom(d, b'WM_PROTOCOLS', 0)
assert x.XInternAtom(d, b'WM_DELETE_WINDOW', 0)
p = subprocess.Popen([executable, '--audio-driver', 'Dummy', '--path', directory, 'res://full-blank-topdown-observer.tscn'], cwd=directory,
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
thread.start()
dummy = 0
started = time.monotonic()
held = set()
P, R, SPACE, ENTER, ESCAPE, F8, TAB = ord('p'), ord('r'), 0x20, 0xff0d, 0xff1b, 0xffc5, 0xff09

def last():
    return samples[-1]
def wait(predicate, label, seconds=8):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if predicate():
            return
        if p.poll() is not None:
            raise AssertionError(label + ': early native exit\n' + '\n'.join(lines[-40:]))
        time.sleep(.015)
    raise AssertionError(label + ': timeout ' + repr(samples[-1:]) + '\n' + '\n'.join(lines[-15:]))
def key(symbol, down, observe=True):
    code = x.XKeysymToKeycode(d, symbol)
    assert code
    assert xt.XTestFakeKeyEvent(d, code, down, 0)
    x.XFlush(d)
    if down:
        held.add(symbol)
    else:
        held.discard(symbol)
    actions.append({'symbol': hex(symbol), 'down': bool(down), 'seconds': round(time.monotonic()-started, 3)})
    # A freshly imported software-rendered window may still be compiling its
    # first frame. Observe each real key edge before releasing it; do not batch
    # a fast press and release ahead of the actual Godot input dispatch.
    physical = {ENTER: 4194309, F8: 4194339, SPACE: 32, P: 80, R: 82, ord('t'): 84, TAB: 4194306,
                0xff51: 4194319, 0xff52: 4194320, 0xff53: 4194321, 0xff54: 4194322}.get(symbol)
    if observe and physical is not None and p.poll() is None:
        wait(lambda: samples and last().get('keys', {}).get(str(physical)) == bool(down),
             'native key edge ' + hex(symbol) + (' pressed' if down else ' released'))
def tap(symbol):
    key(symbol, 1)
    time.sleep(.08)
    key(symbol, 0)
    time.sleep(.15)
def stage(label, scene, visit, pause=.15):
    wait(lambda: samples and last()['sceneId'] == scene and last()['visit'] == visit, label)
    time.sleep(pause)
    assert last()['sceneId'] == scene and last()['visit'] == visit, label + ': unexpected scene visit'
    stages.append({'label': label, 'sample': last()})
def button(identity):
    return next((row for row in last()['menuButtons'] if row['id'] == identity and row['visible']), None)
def ready_button(identity):
    wait(lambda: button(identity) is not None and not button(identity)['disabled'] and last()['menuArmed'], 'actual menu button ready '+identity)
    return button(identity)
def click_button(identity, exiting=False, hold_seconds=.08, expected_visit=None):
    row = ready_button(identity)
    before_frame = last()['frame']
    wait(lambda: last()['frame'] > before_frame, 'rendered menu before click')
    row = button(identity)
    client_x,client_y,child = c.c_int(),c.c_int(),c.c_ulong()
    assert x.XTranslateCoordinates(d,window,root,0,0,c.byref(client_x),c.byref(client_y),c.byref(child))
    rect = row['rect']; viewport=last()['viewportSize']; size=last()['windowSize']
    target_x=client_x.value+round((rect[0]+rect[2]/2)*size[0]/viewport[0])
    target_y=client_y.value+round((rect[1]+rect[3]/2)*size[1]/viewport[1])
    assert xt.XTestFakeMotionEvent(d,-1,target_x,target_y,0)
    x.XSync(d,0)
    assert xt.XTestFakeButtonEvent(d,1,1,0); x.XFlush(d)
    wait(lambda: last()['mouseButtons'].get('1') is True, 'native mouse down')
    time.sleep(hold_seconds)
    if expected_visit is not None:
        assert last()['visit'] == expected_visit, 'held mouse gesture activated or repeated restart before release'
    assert xt.XTestFakeButtonEvent(d,1,0,0); x.XFlush(d)
    actions.append({'mouse': identity, 'rootPosition':[target_x,target_y], 'rect':rect, 'seconds':round(time.monotonic()-started,3)})
    if not exiting:
        wait(lambda: last()['mouseButtons'].get('1') is False, 'native mouse release')
        time.sleep(.15)
def keyboard_button(identity, exiting=False, hold_seconds=.08, expected_visit=None):
    ready_button(identity)
    # Exercise real focus traversal even if the first item already has focus.
    for _ in range(8):
        tap(TAB)
        if button(identity) is not None and button(identity)['focused']:
            break
    assert button(identity)['focused'], 'Tab did not reach '+identity
    if exiting:
        key(ENTER,1)
        time.sleep(.12)
        # A real finish may close the window before the next read-only sample.
        # The caller checks the native exit and terminal runtime event instead.
        key(ENTER,0,observe=False)
    else:
        key(ENTER,1)
        time.sleep(hold_seconds)
        if expected_visit is not None:
            assert last()['visit'] == expected_visit, 'held Enter or echo activated or repeated restart before release'
        key(ENTER,0)
        time.sleep(.15)

def ident(number):
    return flow['identities'][str(number)]
def state():
    return last()['state']
def actor(number):
    return last()['actors'][ident(number)]
def position():
    return actor(301)['position']
def mark(label):
    stages.append({'label': label, 'sample': last()})
def assert_initial():
    assert state() == {'score':0, 'health':3, 'door_open':False}, state()
    wait(lambda:any(row.get('visible') and row.get('text')=='Health: 3' for row in last()['hudTexts']),'visible Health: 3 label after initialization')
    wait(lambda:any(row.get('visible') and row.get('text')=='Score: 0' for row in last()['hudTexts']),'visible Score: 0 label after initialization')
    assert all(actor(number)['visible'] for number in [302,303,304,306])
    assert abs(position()[0]-140) < 1 and abs(position()[1]-380) < 1, position()
def frozen_snapshot():
    return {key:last()[key] for key in ['visit','sceneId','sceneIdentity','state','stateRevision','actors','elapsedSeconds','totalSeconds']}
def assert_frozen(before, label, seconds=.55):
    time.sleep(seconds)
    assert frozen_snapshot() == before, label + ': gameplay advanced during pause'
    mark(label)
def move_axis(axis, target, blocked=False):
    delta = target-position()[axis]
    if abs(delta) < 5:
        return
    symbol = (0xff53 if delta>0 else 0xff51) if axis==0 else (0xff54 if delta>0 else 0xff52)
    key(symbol,1)
    try:
        deadline=time.monotonic()+max(2.5,abs(delta)/180+1)
        while time.monotonic()<deadline:
            if last()['sceneId'] != flow['game']:
                return
            value=position()[axis]
            if value>=target-5 if delta>0 else value<=target+5:
                return
            time.sleep(.015)
        assert blocked, 'movement blocked before target '+repr((axis,target,position()))
    finally:
        key(symbol,0)
        time.sleep(.12)
def move(xv,yv):
    move_axis(0,xv)
    if last()['sceneId']==flow['game']:
        move_axis(1,yv)

try:
    root=x.XDefaultRootWindow(d)
    window=0
    for _ in range(160):
        # An initial Godot window can disappear between XQueryTree and
        # XFetchName. Take a consistent snapshot on this private test display.
        # Never wait for game input, sleep or poll while holding the server.
        r,parent,children,count=c.c_ulong(),c.c_ulong(),c.POINTER(c.c_ulong)(),c.c_uint()
        x.XGrabServer(d)
        try:
            assert x.XQueryTree(d,root,c.byref(r),c.byref(parent),c.byref(children),c.byref(count))
            for index in range(count.value):
                name=c.c_char_p()
                if x.XFetchName(d,children[index],c.byref(name)) and name:
                    try:
                        if flow['assemblyTitle'] in name.value.decode(errors='replace'):
                            window=children[index]
                            break
                    finally:
                        x.XFree(name)
        finally:
            x.XUngrabServer(d)
            x.XFlush(d)
            if children: x.XFree(children)
        if window: break
        time.sleep(.05)
    assert window, 'reference game window missing'
    dummy=x.XCreateSimpleWindow(d,root,1100,0,32,32,0,0,0)
    assert dummy
    x.XMapWindow(d,dummy)
    x.XSetInputFocus(d,window,1,0); x.XSync(d,0)
    wait(lambda:samples and last()['focused'],'authored game focused')
    stage('start-menu',flow['start'],1)
    assert state()=={}
    if flow['startMode']=='keyboard':
        keyboard_button('start',hold_seconds=.35,expected_visit=1)
    else:
        click_button('start',hold_seconds=.35,expected_visit=1)
    stage('first-attempt',flow['game'],2)
    assert_initial()
    wait(lambda:last()['elapsedSeconds'] >= 2.25,'observe a complete animation loop before moving')
    assert_initial()
    move(300,380); move(300,240)
    wait(lambda:state()['score']==1,'first crystal before pause and restart')
    key(0xff53,1); time.sleep(.15); tap(P)
    wait(lambda:last()['pausePhase']=='paused','P pauses real gameplay')
    before=frozen_snapshot(); assert_frozen(before,'held-motion-frozen')
    key(0xff53,0)
    before=frozen_snapshot()
    click_button('resume',hold_seconds=.35,expected_visit=2)
    wait(lambda:last()['pausePhase']=='running','mouse resume')
    assert last()['sceneIdentity']==before['sceneIdentity']
    assert state()==before['state'] and last()['stateRevision']==before['stateRevision']
    resumed_position=position(); time.sleep(.25)
    assert position()==resumed_position,'resume leaked previous held motion'
    mark('mouse-resume-no-input-leak')
    # Real focus loss pauses the active visit. Refocusing never resumes it.
    x.XSetInputFocus(d,dummy,1,0); x.XSync(d,0)
    wait(lambda:not last()['focused'] and last()['pausePhase']=='paused','focus loss auto-pauses')
    before=frozen_snapshot(); assert_frozen(before,'focus-loss-frozen',.35)
    x.XSetInputFocus(d,window,1,0); x.XSync(d,0)
    wait(lambda:last()['focused'],'native refocus')
    assert last()['pausePhase']=='paused','refocus resumed without an explicit command'
    before=frozen_snapshot(); assert_frozen(before,'refocus-remains-paused',.35)
    tap(P); wait(lambda:last()['pausePhase']=='running','explicit resume after focus return')
    mark('explicit-resume-after-focus')
    tap(P); wait(lambda:last()['pausePhase']=='paused','second pause')
    key(0xff53,1); tap(P)
    wait(lambda:last()['pausePhase']=='waiting-for-release','resume waits for movement release')
    before=frozen_snapshot(); assert_frozen(before,'resume-wait-frozen',.35)
    key(0xff53,0); wait(lambda:last()['pausePhase']=='running','release resumes gameplay')
    resumed_position=position(); time.sleep(.25)
    assert position()==resumed_position,'release resumed with a replayed movement edge'
    mark('released-controls-resumed')
    restart = R
    if flow.get('restartKey') == 'KeyT':
        # Observe both physical edges on the old key. The current visit and
        # the deliberately non-initial score must both survive them.
        tap(R)
        assert last()['visit'] == 2 and state()['score'] == 1
        mark('former-restart-key-inactive')
        restart = ord('t')
    key(restart,1)
    stage('same-scene-restart',flow['game'],3)
    time.sleep(.55)
    assert last()['visit']==3,'held restart key repeated across the new visit'
    key(restart,0); assert_initial()
    assert last()['sceneIdentity']!=before['sceneIdentity']
    assert last()['stateRevision']>before['stateRevision']
    move(140,560); move_axis(0,1120,blocked=True)
    assert 1020<position()[0]<1080 and state()['score']==0 and not state()['door_open']
    mark('locked-door-real-collision')
    move(300,560); move(300,240); wait(lambda:state()['score']==1,'first crystal')
    move(300,480); move(570,480); wait(lambda:state()['score']==2,'second crystal')
    move(450,480); move(570,480); assert state()['score']==2,'duplicate crystal collection'
    move(800,480); move(800,200); move(900,200); move(900,240)
    wait(lambda:state()['score']==3 and state()['door_open'],'three crystals unlock door')
    wait(lambda:actor(306)['collisionLayer']==0 and not actor(306)['visible'],'door physically opens')
    assert all(not actor(number)['visible'] for number in [302,303,304])
    assert any(row['text']=='Score: 3' for row in last()['hudTexts'])
    mark('all-crystals-door-open')
    move(1180,240); move(1180,380); stage('victory',flow['win'],4)
    assert state()['score']==3 and state()['health']==3
    click_button('retry',hold_seconds=.35,expected_visit=4)
    stage('mouse-victory-retry',flow['game'],5); assert_initial()
    move(600,380); move(600,300); wait(lambda:state()['health']==2,'first real hazard entry')
    wait(lambda:any(row.get('visible') and row.get('text')=='Health: 2' for row in last()['hudTexts']),'visible Health: 2 label after damage')
    time.sleep(.65); assert state()['health']==2,'stationary hazard repeated'
    mark('hazard-entry-once')
    move(760,300); move(600,300); wait(lambda:state()['health']==1,'second hazard entry')
    move(760,300); move(600,300); stage('failure',flow['fail'],6)
    assert state()['health']==0
    keyboard_button('retry',hold_seconds=.35,expected_visit=6)
    stage('keyboard-failure-retry',flow['game'],7); assert_initial()
    tap(P); wait(lambda:last()['pausePhase']=='paused','final pause')
    mark('paused-before-menu-finish')
    keyboard_button('finish',exiting=True)
    assert p.wait(timeout=12)==0
    thread.join(timeout=2)
    assert not any('SCRIPT ERROR:' in line or 'ERROR:' in line for line in lines),'\n'.join(lines)
    result={'ok':True,'scope':'Actual retained UI-author game: generated menu, physics and pause in Godot/Xvfb/Mesa, driven only by XTest mouse/keyboard/focus; independent read-only observer.',
            'flow':flow,'stages':stages,'samples':samples,'actions':actions,'exitCode':p.returncode}
    (out/'keyboard.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps({'ok':True,'stages':len(stages),'visits':7,'samples':len(samples),'screenshots':len(list((out/'frames').glob('*.png')))}))
finally:
    for symbol in list(held):
        code=x.XKeysymToKeycode(d,symbol)
        if code: xt.XTestFakeKeyEvent(d,code,0,0)
    x.XSync(d,0)
    if dummy:
        x.XDestroyWindow(d,dummy)
        x.XSync(d,0)
    if p.poll() is None:
        p.terminate()
        try:p.wait(timeout=5)
        except subprocess.TimeoutExpired:p.kill();p.wait()
    thread.join(timeout=2)
    (out/'window-output.log').write_text('\n'.join(lines)+'\n')
