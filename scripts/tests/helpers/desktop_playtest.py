"""Extended playtest through the packaged editor on its private test display."""
import json
import os
from pathlib import Path
import re
import time


def read(path):
    return json.loads(path.read_bytes())


def one(files):
    found = list(files)
    if not found:
        return None
    assert len(found) == 1, found
    return found[0]


def memory(pid):
    status = Path('/proc', str(pid), 'status').read_text()
    result = {}
    for name in ('VmRSS', 'VmHWM', 'VmSwap'):
        match = re.search(r'^' + name + r':\s+(\d+) kB', status, re.M)
        result[name] = int(match[1]) if match else 0
    assert result['VmHWM'] >= result['VmRSS'] > 0
    return result


def find_game(parent, project, depth=0):
    """Consider descendants of this test's Studio only."""
    if depth >= 6:
        return None
    for task in Path('/proc', str(parent), 'task').iterdir():
        try:
            children = (task / 'children').read_text().split()
        except FileNotFoundError:
            continue
        for child in children:
            try:
                if Path('/proc', child, 'cwd').readlink() == project:
                    return parent, child
                found = find_game(child, project, depth + 1)
                if found:
                    return found
            except FileNotFoundError:
                continue


def window(ui):
    title = 'Crystal Courtyard' if ui.label == 'courtyard' else 'Sky Crossing'
    for row in ui.winlist():
        # The editor and game share the project title. Some demo titles
        # include a prefix, so distinguish them by their window class.
        match = re.match(r'^(0x[0-9a-f]+) "([^"]+)": \("Godot_Engine" ', row)
        if not match or title not in match[2]:
            continue
        wid = ui.window(match[1] + ' ')
        if wid:
            return wid


def wait_panel(ui, check, label, timeout):
    # Dispatch accessibility changes throughout startup as well as on
    # panel reads. The game can join the desktop before the editor updates.
    def observe():
        ui.refresh_desktop()
        return check()

    return ui.wait_for(observe, label, timeout)


class PlaytestPanel:
    """Read the current build panel, without walking the large file list below it."""

    def __init__(self, ui):
        self.ui = ui
        self.root = None

    def match(self, pattern):
        ui = self.ui
        seen = {}

        def check():
            if self.root is None:
                self.root = ui.find('Build task', roles=('scroll pane',), enabled=False)
                if not self.root:
                    return None
            # A new task or a WebKit accessibility refresh can replace the
            # panel. Only re-read the controls, never send the command again.
            root, self.root = self.root, None
            for node, _ in ui.walk(root):
                role, text = ui.texts(node)
                if text == 'Playtest with saves':
                    break
                if role in ('section', 'paragraph', 'static', 'text'):
                    if 'Elapsed' in text or 'Visit' in text:
                        seen[role] = text[:180]
                    found = pattern.search(text)
                    if found:
                        self.root = root
                        return found.groups()
        try:
            return wait_panel(ui, check, 'playtest panel ' + pattern.pattern, 36)
        except AssertionError:
            ui.log('Last playtest readings', seen)
            raise

    def clock(self, phase):
        pattern = re.compile(phase + r' · Elapsed (\d+):(\d+) · Game time (\d+):(\d+)')
        wall_m, wall_s, game_m, game_s = map(int, self.match(pattern))
        return wall_m * 60 + wall_s, game_m * 60 + game_s

    def counts(self):
        pattern = re.compile(r' · Visit (\d+) · (\d+) events published · (\d+) state changes · (\d+) pending')
        return list(map(int, self.match(pattern)))


def drive(ui):
    seconds = int(os.environ['VIENTO_PLAYTEST_SECONDS'])
    assert seconds in (30, 90, 1800)
    cache = Path(os.environ['XDG_CACHE_HOME']) / 'io.viento.studio/builds/editor'
    file = one(cache.glob('*/org.viento.godot4/*/build.json'))
    build, root = read(file), file.parent
    # The directory is named after the host job. The builder assigns the
    # artifact a separate ID that is carried by each run receipt.
    assert build['status'] == 'succeeded', build['status']
    assert re.fullmatch(r'[0-9a-f-]{36}', build['buildId'])
    phases = build['phases']
    assert [(item['phase'], item['status']) for item in phases] == [
        ('import', 'succeeded'), ('script-check', 'succeeded')]
    ui.report['build'] = {
        'snapshotId': build['snapshotId'], 'buildId': build['buildId'],
        'adapter': build['executionAdapter'], 'tool': build['tool'],
        'scripts': sum(item['path'].endswith('.gd') for item in build['artifact']['files']),
        'phases': [{key: item[key] for key in ('phase', 'status', 'durationMs')} for item in phases],
    }
    ui.save_json('build-phases.json', ui.report['build'])
    paths = ['build.json', 'snapshot.json', 'backend-project.json', 'source-map.json']
    for entry in build['artifact']['files']:
        path = 'project/' + entry['path']
        assert (root / path).resolve().is_relative_to(root / 'project')
        assert ui.sha(root / path) == entry['sha256']
        paths.append(path)
    frozen = {name: ui.sha(root / name) for name in paths}
    assert not list(root.glob('sessions/*'))
    saves = ui.case / 'data/io.viento.studio/preview-data'
    assert not list(saves.rglob('*.json'))
    ui.seek('Build task', roles=('scroll pane',), enabled=False)
    start = time.monotonic()
    ui.click('Extended playtest')
    ui.report['actions'].append('playtest')
    session = wait_panel(ui, lambda: one(root.glob('sessions/*/session.json')), 'new playtest', 50)
    try:
        run_session(ui, seconds, start, session, PlaytestPanel(ui))
    finally:
        if session.exists():
            (ui.case / 'receipt.json').write_bytes(session.read_bytes())
    assert {name: ui.sha(root / name) for name in paths} == frozen
    assert one(root.glob('sessions/*/session.json')) == session
    assert not list(saves.rglob('*.json'))
    ui.report['playtest'].update(frozenFiles=len(frozen), buildId=build['buildId'],
                                 snapshotId=build['snapshotId'], backend=build['backend']['version'])


def run_session(ui, seconds, start, session, panel):
    game = wait_panel(ui, lambda: window(ui), 'Godot window', 50)
    ui.focus_x(game)
    project = session.parent / 'project'
    host, pid = ui.wait_for(lambda: find_game(ui.proc.pid, project), 'running test project')
    assert Path('/proc', pid, 'exe').samefile(os.environ['VIENTO_GODOT_BIN'])
    assert Path('/proc', str(host), 'exe').samefile(ui.application.with_name('viento-node'))
    ui.report['actions'].append('playing')
    readings = []
    cycles = presses = 0

    def press(key, duration=100):
        nonlocal presses
        ui.key(key, hold=duration / 1000)
        presses += 1

    if ui.label == 'courtyard':
        panel.clock('Playing')
        assert panel.counts()[0] == 1
        press('Down')
        press('Return')
        ui.wait_for(lambda: panel.counts()[0] == 2, 'enter courtyard from the start menu')
        press('p')
        start_pause = panel.clock('Playtest paused')
        ui.shot('paused')
        time.sleep(2.2)
        end_pause = panel.clock('Playtest paused')
        assert end_pause[0] > start_pause[0] and end_pause[1] == start_pause[1]
        press('Return')
        ui.wait_for(lambda: panel.clock('Playing')[1] > end_pause[1], 'resumed game time')
        ui.report['pause'] = dict(start=start_pause, end=end_pause, resumed=True)

    next_read = last_visit = unchanged = 0
    while True:
        # A long run reads the counters once per minute. Service the private
        # desktop between key sequences as well, even with no reading due.
        ui.refresh_desktop()
        elapsed = time.monotonic() - start
        assert elapsed < seconds + 300, 'playtest did not advance'
        if elapsed >= next_read:
            assert window(ui) == game and Path('/proc', pid, 'cwd').readlink() == project
            wall, played = panel.clock('Playing')
            visit, events, states, pending = panel.counts()
            if readings:
                prior = readings[-1]
                assert wall >= prior['wall'] and played >= prior['played']
                assert visit >= prior['visits'] and events >= prior['events'] and states >= prior['states']
            point = dict(wall=wall, played=played, visits=visit, events=events, states=states, pending=pending,
                         game=memory(pid), host=memory(host), studio=memory(ui.proc.pid))
            readings.append(point)
            ui.save_json('readings.json', readings)
            ui.log('Playtest', wall, played, visit, events, states)
            if min(wall, played) >= seconds:
                break
            next_read = elapsed + min(60 if seconds >= 1800 else 5, max(1, seconds - min(wall, played)))
            unchanged = unchanged + 1 if last_visit == visit else 0
            last_visit = visit
        if ui.label == 'courtyard':
            press('Right', 610)
            press('Up', 555)
            if not cycles:
                ui.shot('playing')
            press('r')
            time.sleep(0.52)
        else:
            if unchanged:
                press('Left', 1300)
                press('Right', 850)
                press('Left', 1050)
                press('Right', 850)
                unchanged = 0
            else:
                press('Right', 340)
                press('Left', 338)
                press('Right', 340)
            time.sleep(0.42)
            if not cycles:
                ui.shot('playing')
            press('Return')
            time.sleep(0.82)
        cycles += 1
    press('Escape')
    # Capture terminal failures before the isolated application cache is
    # released. A missing or incomplete receipt must still fail this test.
    terminal = ui.wait_for(lambda: read(session)['status'] not in ('starting', 'running') and read(session),
                           'final session record', 60)
    digest = ui.sha(session)
    assert terminal['status'] == 'succeeded', terminal['diagnostics']
    wall, played = panel.clock('Playtest finished')
    final = panel.counts()
    ui.wait_for(lambda: not window(ui) and not project.exists(), 'finished project cleanup')
    ui.seek('Extended playtest')
    ui.focus_x(ui.window('· Viento Studio'))
    ui.trace('finished')
    ui.report['actions'].append('finished')
    assert ui.sha(session) == digest
    ui.report['playtest'] = dict(seconds=seconds, cycles=cycles, keyPresses=presses, readingsKiB=readings,
                                 final=dict(wall=wall, played=played, counts=final),
                                 sessionId=session.parent.name, receipt=digest)
