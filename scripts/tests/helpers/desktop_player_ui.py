"""Drive the private Xvfb/AT-SPI session created by desktop-game.mjs.

The desktop opens actual system pickers. Refuse inherited displays and homes.
Only the caller's private clipboard and its own application are used.
"""
import ctypes as C
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time
import traceback
import zipfile
import gi
from PIL import ImageGrab
if not __debug__:
    raise RuntimeError('Smoke checks need Python assertions')
case = Path.cwd()
assert case.parent == Path('/tmp') and case.name.startswith('viento-player-ui-')
assert Path(os.environ['HOME']) == case / 'home' and os.environ['PULSE_SERVER'] == 'unix:/nonexistent'
assert re.fullmatch(':\\d+', os.environ['DISPLAY']) and Path(os.environ['XDG_RUNTIME_DIR']) == case / 'runtime'
assert Path(os.environ['XAUTHORITY']).resolve().is_relative_to(case / 'tmp')
alsa = Path(os.environ['ALSA_CONFIG_PATH'])
assert alsa.resolve() == case / 'config/test-alsa.conf'
assert alsa.read_text() == 'pcm.!default { type null }\n'
assert os.environ['DBUS_SESSION_BUS_ADDRESS'] and (not os.environ.get('WAYLAND_DISPLAY'))
mode = sys.argv[4]
assert mode in ('progress', 'player', 'playtest', 'recovery', 'scene-review', 'scene-field', 'projection-impact')
# During a long playtest, cached AT-SPI children can disappear even though
# the private registry still lists Studio. Read the live controls in this
# observer only. Pass the original environment to Studio and its children.
application_env = None
if mode == 'playtest':
    application_env = dict(os.environ)
    os.environ['ATSPI_NO_CACHE'] = '1'
gi.require_version('Atspi', '2.0')
from gi.repository import Atspi, Gio, GLib
Atspi.init()

def enable_a11y():
    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    for feature in ['IsEnabled', 'ScreenReaderEnabled']:
        bus.call_sync('org.a11y.Bus', '/org/a11y/bus', 'org.freedesktop.DBus.Properties', 'Set', GLib.Variant('(ssv)', ('org.a11y.Status', feature, GLib.Variant('b', True))), None, Gio.DBusCallFlags.NONE, 3000, None)
    return Atspi.get_desktop(0)
desk = enable_a11y()
Atspi.set_timeout(2200, 4200)

def log(*args):
    print(*args, flush=True)

def sha(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def winlist():
    data = subprocess.check_output(['xwininfo', '-root', '-tree'], text=True)
    return [v.strip() for v in data.splitlines() if '"' in v and '(has no name)' not in v][:32]

def owners():
    return [desk.get_child_at_index(i) for i in range(desk.get_child_count())]

def refresh_desktop():
    # A cached desktop can be empty after a window registers. Bound each
    # pass so bus traffic cannot keep the caller from checking its deadline.
    global desk
    loop = GLib.MainContext.default()
    for _ in range(100):
        if not loop.iteration(False):
            break
    if not owners():
        desk = Atspi.get_desktop(0)

def walk(node, depth=0):
    if not node or depth > 30:
        return
    yield (node, depth)
    try:
        for i in range(min(400, node.get_child_count())):
            yield from walk(node.get_child_at_index(i), depth + 1)
    except GLib.Error:
        pass

def texts(node):
    role = node.get_role_name()
    label = node.get_name() or ''
    if not label and role in ('label', 'paragraph', 'heading', 'static', 'text', 'entry', 'section',
                              'description term', 'description value'):
        try:
            if 'Text' in node.get_interfaces():
                label = Atspi.Text.get_text(node, 0, min(220, node.get_character_count()))
        except GLib.Error:
            pass
    return (role, label)

def shot(tag):
    image = ImageGrab.grab(xdisplay=os.environ['DISPLAY'])
    assert image.width == 1520
    image.save(tag + '.png')

def trace(tag):
    time.sleep(0.28)
    shot(tag)
    info = winlist()
    count = 0
    for root in owners():
        for node, depth in walk(root):
            try:
                role, label = texts(node)
                count += 1
                if not label and role in ['panel', 'filler', 'section', 'scroll pane', 'block quote', 'grouping']:
                    continue
                states = node.get_state_set()
                state = ''.join((mark for value, mark in [(Atspi.StateType.SENSITIVE, 's'), (Atspi.StateType.VISIBLE, 'v'), (Atspi.StateType.SHOWING, 'w'), (Atspi.StateType.ENABLED, 'e'), (Atspi.StateType.FOCUSED, 'f')] if states.contains(value)))
                info.append('%s%s %s %s' % (' ' * depth, role, state, label.replace('\n', ' ')[:150]))
            except GLib.Error:
                pass
    Path(tag + '.txt').write_text('\n'.join(info) + '\n')
    log('inspected', tag, count, 'objects', len(owners()), 'applications')

def wait_for(check, label, timeout=25):
    last = None
    until = time.monotonic() + timeout
    while time.monotonic() < until:
        if proc.poll() is not None:
            raise AssertionError('Studio exited ' + str(proc.returncode))
        try:
            val = check()
            if val:
                return val
        except GLib.Error as err:
            last = err
        time.sleep(0.24)
    raise AssertionError('Timed out waiting for ' + label + ' ' + str(last or ''))

def find(label, roles=('push button', 'button', 'combo box'), enabled=True, root=None):
    for app in [root] if root else owners():
        for node, depth in walk(app):
            try:
                role, name = texts(node)
                if roles and role not in roles:
                    continue
                if not (name == label if isinstance(label, str) else label.search(name)):
                    continue
                if enabled and (not node.get_state_set().contains(Atspi.StateType.ENABLED)):
                    continue
                return node
            except GLib.Error:
                continue

def seek(label, roles=('push button', 'button', 'combo box'), timeout=20, enabled=True, root=None):
    return wait_for(lambda: find(label, roles, enabled, root), 'control ' + str(label), timeout)

def action(node):
    log('action', str(texts(node))[:118])
    assert node.get_n_actions() > 0
    assert node.do_action(0)
    time.sleep(0.32)

def click(*args, **kwargs):
    action(seek(*args, **kwargs))

def key(*keys, hold=0.075):
    codes = [x11.XKeysymToKeycode(display, x11.XStringToKeysym(k.encode())) for k in keys]
    assert all(codes)

    def press(code, down):
        assert xt.XTestFakeKeyEvent(display, code, int(down), 0)
        x11.XFlush(display)
    try:
        for code in codes:
            press(code, True)
        time.sleep(hold)
    finally:
        for code in reversed(codes):
            press(code, False)
        time.sleep(0.12)

def paste(value):
    clip = subprocess.Popen(['xclip', '-selection', 'clipboard', '-loops', '0', '-quiet'], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        clip.stdin.write(value.encode())
        clip.stdin.close()
        time.sleep(0.16)
        key('Control_L', 'v')
        time.sleep(0.36)
    finally:
        if clip.poll() is None:
            clip.terminate()
        clip.wait(timeout=3)

def xinit():
    global x11, xt, display
    x11 = C.CDLL('libX11.so.6')
    xt = C.CDLL('libXtst.so.6')
    x11.XOpenDisplay.argtypes = [C.c_char_p]
    x11.XOpenDisplay.restype = C.c_void_p
    x11.XCloseDisplay.argtypes = [C.c_void_p]
    x11.XStringToKeysym.argtypes = [C.c_char_p]
    x11.XStringToKeysym.restype = C.c_ulong
    x11.XKeysymToKeycode.argtypes = [C.c_void_p, C.c_ulong]
    x11.XKeysymToKeycode.restype = C.c_uint
    x11.XFlush.argtypes = [C.c_void_p]
    xt.XTestFakeKeyEvent.argtypes = [C.c_void_p, C.c_uint, C.c_int, C.c_ulong]
    display = x11.XOpenDisplay(os.environ['DISPLAY'].encode())
    assert display

def focus_x(wid):
    assert wid
    x11.XSetInputFocus.argtypes = [C.c_void_p, C.c_ulong, C.c_int, C.c_ulong]
    x11.XSetInputFocus(display, wid, 2, 0)
    x11.XFlush(display)
    time.sleep(0.23)

def close_window(window):

    class Data(C.Union):
        _fields_ = [('l', C.c_long * 5), ('b', C.c_char * 20)]

    class Msg(C.Structure):
        _fields_ = [('type', C.c_int), ('serial', C.c_ulong), ('send_event', C.c_int), ('display', C.c_void_p), ('window', C.c_ulong), ('message_type', C.c_ulong), ('format', C.c_int), ('data', Data)]

    class Event(C.Union):
        _fields_ = [('msg', Msg), ('pad', C.c_long * 24)]
    x11.XInternAtom.argtypes = [C.c_void_p, C.c_char_p, C.c_int]
    x11.XInternAtom.restype = C.c_ulong
    x11.XSendEvent.argtypes = [C.c_void_p, C.c_ulong, C.c_int, C.c_long, C.POINTER(Event)]
    ev = Event()
    ev.msg.type = 33
    ev.msg.display = display
    ev.msg.window = window
    ev.msg.message_type = x11.XInternAtom(display, b'WM_PROTOCOLS', 0)
    ev.msg.format = 32
    ev.msg.data.l[0] = x11.XInternAtom(display, b'WM_DELETE_WINDOW', 0)
    assert x11.XSendEvent(display, window, 0, 0, C.byref(ev))
    x11.XFlush(display)
    time.sleep(0.4)

def window(substring):
    for line in winlist():
        if substring in line:
            m = re.match('(0x[0-9a-f]+)', line)
            if m:
                state = subprocess.run(['xwininfo', '-id', m.group(1)], capture_output=True, text=True)
                if 'Map State: IsViewable' in state.stdout:
                    return int(m.group(1), 16)

def save_json(name, obj):
    Path(name).write_text(json.dumps(obj, indent=2, ensure_ascii=False) + '\n')

def setup(language):
    directory = case / 'config/io.viento.studio'
    directory.mkdir(parents=True)
    save_json(directory / 'preferences.json', {'language': language})

def run(app, scenario):
    global proc
    assert app.is_absolute() and app.name == 'viento-studio' and app.is_file()
    xinit()
    with open('app.out', 'w') as out, open('app.err', 'w') as err:
        proc = subprocess.Popen([str(app)], stdout=out, stderr=err, start_new_session=True, env=application_env)
    try:
        scenario()
    except BaseException:
        traceback.print_exc()
        trace('failure')
        raise
    finally:
        try:
            if proc.poll() is None:
                wd = window('Viento Studio')
                if wd:
                    close_window(wd)
                try:
                    proc.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    pass
        finally:
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGTERM)
                try:
                    proc.wait(timeout=6)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait()
            log('application exit', proc.returncode)
            x11.XCloseDisplay(display)
    assert proc.returncode == 0, proc.returncode

def chooser(title, location):
    wid = wait_for(lambda: window(title), 'picker ' + title, 10)
    focus_x(wid)
    assert location.resolve().is_relative_to(case)
    key('Control_L', 'l')
    time.sleep(0.14)
    key('Control_L', 'a')
    paste(str(location))
    key('Return')
    time.sleep(0.75)
    return wid
application = Path(sys.argv[1])
label = sys.argv[2]
target = sys.argv[3]
archive = case / 'trial.viento.zip'
restores = case / 'restore'
restores.mkdir()
setup('en')
report = {'game': label, 'object': target, 'archive': sha(archive), 'actions': []}

def tree(folder):
    return {str(p.relative_to(folder)): sha(p) for p in sorted(folder.rglob('*')) if p.is_file() and (not str(p.relative_to(folder)).startswith('.viento/cache/'))}

def verify_content(folder, expected_edits=None):
    with zipfile.ZipFile(archive, 'r') as z:
        entries = [p for p in z.namelist() if not p.endswith('/') and p != 'manifest.json']
        before = {n: hashlib.sha256(z.read(n)).hexdigest() for n in entries}
    if expected_edits:
        additions = set(expected_edits) - set(before)
        if additions:
            assert mode == 'projection-impact' and additions == {'.viento/world-transactions/head.json'}
        before.update(expected_edits)
    after = tree(folder)
    lock = folder / '.viento/session.lock'
    assert lock.is_file() and (not lock.is_symlink()) and (lock.stat().st_size == 0)
    assert after.pop('.viento/session.lock') == hashlib.sha256(b'').hexdigest()
    report['emptySessionLock'] = True
    if after != before:
        missing = set(before) - set(after)
        changed = {k for k in before if k in after and before[k] != after[k]}
        extra = set(after) - set(before)
        raise AssertionError(('source bytes differ', sorted(missing)[:5], sorted(changed)[:5], sorted(extra)[:5]))
    return after

def import_editor():
    seek('Import project archive', timeout=40)
    focus_x(window('Viento Studio'))
    trace('library')
    click('Import project archive')
    chooser('Choose a Viento project archive', archive)
    chooser('Choose import location', restores)
    log('Chose new restore directory')
    wait_for(lambda: list(restores.glob('*/workspace.json')), 'restored author project', 12)
    work = next(restores.iterdir())
    assert work.resolve().parent == restores
    time.sleep(3)
    shot('opening')
    seek('World & objects', timeout=45)
    focus_x(window('· Viento Studio'))
    trace('editor')
    report['actions'].append('import')
    return work

def select_assembly():
    click('World & objects')
    search = seek('Search objects', ['entry', 'text', 'search box'])
    assert search.grab_focus()
    time.sleep(0.2)
    paste(target)
    time.sleep(0.5)
    trace('selected')
    source = 'documents/projects/' + ('crossing.json' if label == 'crossing' else 'game.json')
    previous = 'documents/' + ('physics/crossing.json' if label == 'crossing' else
                               'guide.md' if mode in ('progress', 'recovery') else 'scenes/fail.json')
    restore = 'Clear search and return to selection'
    seek(restore)
    assert not find('Actions and outputs')
    seek(previous, roles=['paragraph', 'text', 'static'], enabled=False)
    click(restore)
    seek('Actions and outputs')
    seek(re.compile(re.escape(previous) + '\\Z'), roles=['paragraph', 'text', 'static'], enabled=False)
    assert not find(restore)
    report['actions'].append('return-to-previous')
    assert search.grab_focus()
    time.sleep(0.2)
    paste(target)
    seek(restore)
    assert not find('Actions and outputs')
    if label == 'crossing':
        key('Return')
        report['actions'].append('enter')
    else:
        click(re.compile(re.escape(source) + '\\Z'), roles=['toggle button', 'button'])
        report['actions'].append('click')
    seek(re.compile(re.escape(source) + '\\Z'), roles=['paragraph', 'text', 'static'], enabled=False)
    assert not find(restore)
    if not find('Review build plan'):
        click('Actions and outputs')
    seek('Review build plan')
    report['actions'].append('select')
    trace('actions')
    click('Review build plan')
    seek('Go to Build and run', timeout=60)
    trace('review')
    report['actions'].append('review')
    if mode == 'scene-review':
        return
    click('Go to Build and run')
    click('Build project', timeout=30)
    click('View project details', timeout=120)
    entry = {'player': 'Export Linux game', 'progress': 'Playtest with saves',
             'recovery': 'Playtest with saves', 'playtest': 'Extended playtest'}
    seek(entry[mode], timeout=40, roles=None)
    shot('built')
    report['actions'].append('build')

def export_game():
    click('Export Linux game')
    seek('Create standalone game')
    trace('export')
    click('Create standalone game')
    def prepared():
        if find('Save package'):
            return True
        if find('Create standalone game'):
            raise AssertionError('Preparation ended without a package')
        return False
    time.sleep(0.5)
    wait_for(prepared, 'verified player delivery', 180)
    report['actions'].append('prepared')
    trace('prepared')
    click('Save package')
    wid = wait_for(lambda: window('Save exported file'), 'save package picker', 18)
    focus_x(wid)
    shot('save-dialog')
    key('Escape')
    wait_for(lambda: not window('Save exported file'), 'cancelled dialog')
    seek('Save package')
    assert not list((case / 'home' / 'Downloads').iterdir())
    report['actions'].append('cancel-download')
    click('Save package')
    wid = wait_for(lambda: window('Save exported file'), 'reopened package picker', 18)
    focus_x(wid)
    key('Return')
    wait_for(lambda: not window('Save exported file'), 'completed save dialog')

    def result():
        choices = list((case / 'home' / 'Downloads').glob('*.zip'))
        if len(choices) == 1 and zipfile.is_zipfile(choices[0]):
            return choices[0]
    exported = wait_for(result, 'finished standalone ZIP', 40)
    with zipfile.ZipFile(exported, 'r') as z:
        assert z.testzip() is None
        report['delivery'] = {'file': exported.name, 'sha256': sha(exported), 'bytes': exported.stat().st_size, 'entries': len(z.infolist())}
    report['actions'].append('download')
    trace('saved')
    log('Saved after cancel', report['delivery'])


def activate(control):
    node = seek(control, roles=['unknown', 'button', 'push button'])
    focus_x(window('· Viento Studio'))
    assert node.grab_focus(), control
    time.sleep(0.18)
    key('space')
    time.sleep(0.45)

def choose_json(control, file):
    activate(control)
    wait_for(lambda: window('Select File'), 'opened JSON picker')
    trace('picker-' + file.stem)
    chooser('Select File', file)
    focus_x(window('· Viento Studio'))

def fill_profile_field(label, value):
    # WebKit embeds the current value after the accessible label.
    field = seek(re.compile('^' + re.escape(label) + '(?: |$)'), roles=['text', 'entry'])
    log('fill', label)
    focus_x(window('· Viento Studio'))
    assert field.grab_focus(), label
    time.sleep(0.15)
    key('Control_L', 'a')
    paste(value)
    wait_for(lambda: Atspi.Text.get_text(field, 0, -1) == value, label + ' input')


def draft_profile():
    profile = json.loads((case / 'profile.json').read_text())
    click('Set up here')
    trace('form-start')
    fill_profile_field('Slot name', profile['slotId'])
    fill_profile_field('Content version', str(profile['contentVersion']))
    # A duplicate must block review without discarding the rest of the draft.
    fields = ', '.join(reversed(profile['keys']))
    fill_profile_field('Save fields', fields + ', ' + profile['keys'][0])
    disabled = seek('Review save slot', enabled=False)
    assert not disabled.get_state_set().contains(Atspi.StateType.ENABLED)
    trace('duplicate')
    fill_profile_field('Save fields', fields)
    seek('Review save slot')
    activate('View profile JSON')
    click('Select all JSON')
    key('Control_L', 'c')
    # This process runs inside the private Xvfb display of withDesktopGame.
    selected = subprocess.check_output(['xclip', '-selection', 'clipboard', '-o'], timeout=4)
    assert json.loads(selected) == profile
    trace('form-reviewed')
    report['draft'] = {'selected': json.loads(selected), 'duplicateBlocked': True}


def transfer_save(work, before):
    activate('Playtest with saves')
    seek('Choose save profile (JSON)')
    if os.getenv('VIENTO_TEST_PROFILE_SOURCE') == 'inline':
        draft_profile()
    else:
        choose_json('Choose save profile (JSON)', case / 'profile.json')
    click('Review save slot')
    seek('Play with this slot')
    report['actions'].append('profile')
    activate('Transfer a playtest save')
    incoming = case / 'transfer.viento-progress.json'
    choose_json('Choose transfer file', incoming)
    click('Review import')
    seek('Import into empty slot')
    trace('import-review')
    report['actions'].append('review-import')
    click('Import into empty slot')
    slots = case / 'data/io.viento.studio/preview-data'
    wait_for(lambda: list(slots.rglob('*.json')), 'imported save')
    seek('Review save slot')
    trace('imported')
    report['actions'].append('import-slot')
    click('Review save slot')
    seek('Play with this slot')
    if not find('Export save'):
        activate('Transfer a playtest save')
    seek('Export save')
    downloads = case / 'home/Downloads'
    previous = tree(slots)
    assert previous
    assert not list(downloads.iterdir())
    for attempt in ('cancel', 'save'):
        activate('Export save')
        picker = wait_for(lambda: window('Save exported file'), 'playtest save picker', 18)
        focus_x(picker)
        shot('save-dialog-' + attempt)
        assert not list(downloads.iterdir())
        key('Escape' if attempt == 'cancel' else 'Return')
        wait_for(lambda: not window('Save exported file'), 'native save dialog closed')
        seek('Export save')
        time.sleep(0.4)
        trace('result-' + attempt)
        assert tree(slots) == previous
        assert verify_content(work) == before
        if attempt == 'cancel':
            assert not list(downloads.iterdir())
            report['actions'].append('cancelled')
    files = list(downloads.iterdir())
    assert len(files) == 1
    published = files[0]
    assert published.is_file() and not published.is_symlink()
    parsed = json.loads(published.read_bytes())
    original = json.loads(incoming.read_bytes())
    assert parsed['entries'] == original['entries']
    assert parsed['profile'] == original['profile'] == json.loads((case / 'profile.json').read_bytes())
    assert published.name == 'viento-' + parsed['profile']['slotId'] + '-' + sha(published)[:12] + '.viento-progress.json'
    report['delivery'] = {'file': published.name, 'sha256': sha(published),
                          'bytes': published.stat().st_size, 'generation': parsed['sourceGeneration']}
    report['actions'].append('exported')
    assert not list(work.rglob('*.viento-progress.json'))

def scenario():
    work = import_editor()
    before = verify_content(work)
    report['authorFiles'] = len(before)
    if mode not in ('scene-field', 'projection-impact'):
        select_assembly()
    expected_edits = None
    if mode == 'projection-impact':
        from desktop_projection_impact import review_defaults
        expected_edits = review_defaults(sys.modules[__name__], work)
    elif mode == 'scene-field':
        from desktop_scene_field import edit_instance
        expected_edits = edit_instance(sys.modules[__name__], work)
    elif mode == 'scene-review':
        from desktop_scene_review import compare
        expected_edits = compare(sys.modules[__name__], work)
    elif mode == 'progress':
        transfer_save(work, before)
    elif mode == 'recovery':
        from desktop_recovery import recover
        recover(sys.modules[__name__])
        assert verify_content(work) == before
    elif mode == 'playtest':
        from desktop_playtest import drive
        drive(sys.modules[__name__])
        assert verify_content(work) == before
    else:
        export_game()
        assert verify_content(work) == before
        click('Back to project details')
        wait_for(lambda: not list(work.glob('.viento/cache/exports/*')), 'release package', 16)
    close_window(window('· Viento Studio'))
    seek('Open', timeout=30)
    trace('returned')
    with open(work / '.viento/session.lock', 'rb') as f:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(f, fcntl.LOCK_UN)
    report['actions'].append('release')
    assert verify_content(work, expected_edits) == {**before, **(expected_edits or {})}
run(application, scenario)
report['exit'] = proc.returncode
save_json('report.json', report)
