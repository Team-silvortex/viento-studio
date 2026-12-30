"""Read the two fixed 960 x 540 reference games on the private X server.

These cues are specific to the supplied fixtures. Final assertions still use
the independent session records, build IDs and saved files.
"""
import os
import re
import subprocess
from PIL import ImageGrab


class ReferenceWindow:
    def __init__(self, game):
        geometry = subprocess.check_output(['xwininfo', '-id', str(game)], text=True)

        def prop(name):
            return int(re.search(re.escape(name) + r':\s*(-?\d+)', geometry)[1])

        assert (prop('Width'), prop('Height')) == (960, 540)
        self.left = prop('Absolute upper-left X')
        self.top = prop('Absolute upper-left Y')

    def capture(self):
        frame = ImageGrab.grab(xdisplay=os.environ['DISPLAY'])
        assert 0 <= self.left <= frame.width - 960 and 0 <= self.top <= frame.height - 540
        pixels = frame.load()
        return frame, lambda x, y: pixels[self.left + x, self.top + y][:3]

    @staticmethod
    def player_x(pixel, x1, x2, y):
        points = []
        for x in range(x1, x2, 2):
            for row in range(y - 17, y + 18, 2):
                r, g, b = pixel(x, row)
                if 94 < r < 181 and g > 213 and 169 < b < 235:
                    points.append(x)
        if len(points) >= 16:
            return (min(points) + max(points)) // 2

    def crossing(self):
        """Ignore loading screens and the brief gap before the retry menu."""
        frame, pixel = self.capture()

        def bar(x):
            r, g, b = pixel(x, 51)
            return g > 200 and r < 160 and b > 160

        if bar(790):
            x = self.player_x(pixel, 4, 336, 420)
            if x is not None:
                return (2 if bar(912) else 1), x, frame
        else:
            x = self.player_x(pixel, 820, 861, 115)
            if x is not None and abs(x - 840) < 4:
                return 0, x, frame

    def checkpoint(self, expected_x):
        state = self.crossing()
        if state and state[0] == 2 and abs(state[1] - expected_x) < 4:
            return state[2]

    def courtyard_first_choice(self):
        # The first button has a bright focus line above its text.
        frame, pixel = self.capture()
        if any(all(min(pixel(x, y)) > 170 for x in (250, 480, 710)) for y in range(108, 114)):
            return frame

    def courtyard_level(self, loaded):
        frame, pixel = self.capture()
        # The camera centers the player vertically. Check the visible
        # spawn and distinguish two saved hearts from a fresh full bar.
        x = self.player_x(pixel, 118, 163, 270)

        def bar(point):
            r, g, b = pixel(point, 51)
            return g > 200 and r < 160 and b > 160
        if x is not None and abs(x - 140) < 4 and bar(790) and bar(915) == (not loaded):
            return frame
