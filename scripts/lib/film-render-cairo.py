"""Headless drawing adapter. Reads only the host's sampled render plan."""
import io
import json
import math
import subprocess as sp
import sys
from pathlib import Path

import cairo
import gi

gi.require_version("Pango", "1.0")
gi.require_version("PangoCairo", "1.0")
from gi.repository import Pango, PangoCairo

FFMPEG = ["/usr/bin/ffmpeg", "-nostdin", "-v", "error", "-xerror",
          "-filter_threads", "1", "-threads", "1", "-max_pixels", "16777216"]
PROBE = ["/usr/bin/ffprobe", "-v", "error"]
FORMATS = {".png": "png_pipe", ".jpg": "jpeg_pipe", ".jpeg": "jpeg_pipe",
           ".webp": "webp_pipe", ".mp4": "mov", ".mov": "mov", ".webm": "matroska"}


class MediaError(Exception):
    pass


def check():
    sp.run([*PROBE, "-version"], stdout=sp.DEVNULL, check=True)
    encoders = sp.check_output([*FFMPEG, "-encoders"])
    if b" libx264 " not in encoders or b" aac " not in encoders:
        sys.exit(2)
    PangoCairo.create_layout(cairo.Context(cairo.ImageSurface(cairo.FORMAT_RGB24, 2, 2)))


def close_process(proc):
    if proc.stdout:
        proc.stdout.close()
    if proc.poll() is None:
        proc.kill()
    proc.wait()


class Picture:
    """One monotonic source clock per active clip, including outgoing tails."""
    def __init__(self, source, fps, first):
        fmt = FORMATS.get(Path(source).suffix)
        if not fmt:
            raise MediaError()
        args = ["-protocol_whitelist", "file", "-f", fmt, "-i", source]
        info = json.loads(sp.check_output([*PROBE, "-select_streams", "v:0",
            "-show_entries", "stream=width,height,sample_aspect_ratio:stream_side_data=rotation",
            "-of", "json", *args]))
        if not info["streams"]:
            raise MediaError()
        stream = info["streams"][0]
        w, h = stream.get("width", 0), stream.get("height", 0)
        if not w or not h or max(w, h) > 8192 or w * h > 16777216:
            sys.exit(4)
        self.reader = None
        if fmt.endswith("_pipe"):
            # PNG reader converts straight alpha to Cairo's premultiplied ARGB.
            png = sp.check_output([*FFMPEG, *args, "-map", "0:v:0", "-frames:v", "1",
                                   "-c:v", "png", "-threads", "1", "-f", "image2pipe", "pipe:1"])
            self.surface = cairo.ImageSurface.create_from_png(io.BytesIO(png))
            return
        if (stream.get("sample_aspect_ratio", "1:1") not in ("1:1", "N/A", "0:1")
                or any(s.get("rotation", 0) for s in stream.get("side_data_list", []))):
            raise MediaError()
        # All source positions use *sequence* frames. Preserve a second of
        # preroll for nonmatching time bases and trim on the resampled clock.
        n, d = map(int, fps.split("/"))
        # Seek on a whole sequence frame that FFmpeg can represent in
        # microseconds, even at rates such as 24000/1001.
        step = n // math.gcd(n, 1_000_000)
        skip_frames = max(0, first - math.ceil(n / d)) // step * step
        skip_us = skip_frames * d * 1_000_000 // n
        trim = first - skip_frames
        self.frame = first - 1
        self.buffer = bytearray(w * h * 4)
        self.surface = cairo.ImageSurface.create_for_data(self.buffer, cairo.FORMAT_RGB24, w, h)
        filters = f"fps={fps}:start_time=0:round=up:eof_action=pass,trim=start_frame={trim},scale={w}:{h}"
        self.reader = sp.Popen([*FFMPEG, "-ss", f"{skip_us}us", *args, "-map", "0:v:0", "-an",
            "-vf", filters, "-threads", "1", "-pix_fmt", "bgr0", "-f", "rawvideo", "pipe:1"],
            stdout=sp.PIPE)

    def sample(self, frame):
        if self.reader:
            if frame < self.frame:
                raise MediaError()
            while self.frame < frame:
                self.surface.flush()
                if self.reader.stdout.readinto(self.buffer) != len(self.buffer):
                    raise MediaError()
                self.surface.mark_dirty()
                self.frame += 1
        return self.surface

    def close(self):
        if self.reader:
            close_process(self.reader)


def draw_text(ctx, row, w, h):
    size = row["fontSize"]
    pad = size * .3 if row["backdrop"] else 0
    font = Pango.FontDescription("Sans Semi-Bold")
    font.set_absolute_size(size * Pango.SCALE)
    layout = PangoCairo.create_layout(ctx)
    layout.set_font_description(font)
    layout.set_width(max(1, round((w - pad * 2) * Pango.SCALE)))
    layout.set_alignment(Pango.Alignment.CENTER)
    layout.set_wrap(Pango.WrapMode.WORD_CHAR)
    layout.set_text(row["text"], -1)
    bounds = layout.get_pixel_extents()[1]
    left, top = (w - bounds.width) / 2, (h - bounds.height) / 2
    if pad:
        ctx.set_source_rgba(0, 0, 0, .72)
        ctx.rectangle(left - pad, top - size * .09, bounds.width + pad * 2, bounds.height + size * .18)
        ctx.fill()
    ctx.set_source_rgb(*(v / 255 for v in bytes.fromhex(row["color"][1:])))
    ctx.move_to(left - bounds.x, top - bounds.y)
    PangoCairo.show_layout(ctx, layout)


def draw_picture(ctx, image, w, h, fit):
    iw, ih = image.get_width(), image.get_height()
    scale = (max if fit == "cover" else min)(w / iw, h / ih)
    ctx.translate((w - iw * scale) / 2, (h - ih * scale) / 2)
    ctx.scale(scale, scale)
    ctx.rectangle(0, 0, iw, ih)
    ctx.clip()
    ctx.set_source_surface(image)
    ctx.get_source().set_extend(cairo.EXTEND_PAD)
    ctx.paint()


class Canvas:
    def __init__(self, plan, fps):
        self.plan, self.fps = plan, fps
        self.w, self.h = plan["width"], plan["height"]
        self.surface = cairo.ImageSurface(cairo.FORMAT_RGB24, self.w, self.h)
        self.ctx = cairo.Context(self.surface)
        self.active = {}

    def picture(self, key, asset, frame, w, h, fit="contain"):
        if key not in self.active:
            self.active[key] = Picture(self.plan["assets"][asset], self.fps, frame)
        draw_picture(self.ctx, self.active[key].sample(frame), w, h, fit)

    def base(self, index, frame):
        ctx = self.ctx
        ctx.save()
        ctx.set_source_rgb(0, 0, 0)
        ctx.paint()
        clip = self.plan["clips"][index]
        if "assetId" in clip:
            self.picture(index, clip["assetId"], frame, self.w, self.h)
        else:
            draw_text(ctx, dict(text=clip["label"], fontSize=self.w / 20,
                                color="#ffffff", backdrop=False), self.w, self.h)
        ctx.restore()

    def release(self, keep):
        for key in self.active.keys() - keep:
            self.active.pop(key).close()

    def compose(self, frame):
        ctx = self.ctx
        index = frame["index"]
        trans = frame.get("transition")
        keep = {item["id"] for item in frame["layers"]}
        keep.add(index)
        if trans:
            keep.add(index - 1)
        self.release(keep)
        if trans:
            self.base(index - 1, trans["sourceFrame"])
        ctx.save()
        dissolve = trans and trans["kind"] == "dissolve"
        if dissolve:
            ctx.push_group()
        elif trans:
            ctx.rectangle(0, 0, self.w * trans["progress"], self.h)
            ctx.clip()
        self.base(index, frame["sourceFrame"])
        if dissolve:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(trans["progress"])
        ctx.restore()
        for pose in frame["layers"]:
            row = self.plan["layers"][pose["id"]]
            w, h = self.w * pose["width"] / 100, self.h * pose["height"] / 100
            ctx.save()
            ctx.translate(self.w * pose["x"] / 100, self.h * pose["y"] / 100)
            ctx.rectangle(0, 0, w, h)
            ctx.clip()
            ctx.push_group()
            if row.get("assetId"):
                self.picture(row["id"], row["assetId"], pose["sourceFrame"], w, h, row["fit"])
            else:
                draw_text(ctx, row, w, h)
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(pose["opacity"] / 100)
            ctx.restore()
        self.surface.flush()
        return self.surface.get_data()


def encode(plan):
    fps = "{numerator}/{denominator}".format(**plan["rate"])
    canvas = Canvas(plan, fps)
    size = f"{canvas.w}x{canvas.h}"
    encoder = sp.Popen([*FFMPEG, "-n", "-f", "rawvideo", "-pix_fmt", "bgr0", "-video_size", size,
        "-framerate", fps, "-i", "pipe:0", "-f", "f32le", "-ar", "48000", "-ac", "2", "-i", "mix.f32",
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "libx264", "-threads:v", "2", "-preset", "veryfast",
        "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        "-fs", str(plan["maxBytes"]), "-f", "mp4", plan["output"]], stdin=sp.PIPE)
    try:
        for count, frame in enumerate(plan["frames"], 1):
            encoder.stdin.write(canvas.compose(frame))
            print(count, flush=True)
        encoder.stdin.close()
        if encoder.wait() != 0:
            sys.exit(1)
    finally:
        canvas.release(set())
        close_process(encoder)


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        check()
    else:
        try:
            with open("render.json", encoding="utf-8") as handle:
                encode(json.load(handle))
        except (sp.CalledProcessError, MediaError, cairo.Error):
            sys.exit(3)
