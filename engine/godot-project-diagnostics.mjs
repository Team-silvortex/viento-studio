import { GODOT_PREVIEW_LIMITS } from './godot-project-preview.mjs';

// Consume the live stream before the bounded console tail rotates. A source
// link can only point at a file from the reviewed snapshot, on the same pipe.
export function createNativeGodotDiagnostics(files, onDiagnostic) {
  const known = new Set(files.filter(file => file.readable).map(file => file.path));
  const pipes = { stdout: { tail: '' }, stderr: { tail: '' } };
  let count = 0;
  function line(pipe, input) {
    const value = input.replace(/\x1b\[[0-9;]*m/g, '').trim();
    if (/^(?:SCRIPT ERROR|ERROR):/.test(value)) {
      count++;
      pipe.current = null;
      if (count > GODOT_PREVIEW_LIMITS.diagnostics) return;
      pipe.current = { message: value.slice(0, 2048) };
      pipe.remaining = 4;
      onDiagnostic(pipe.current);
    }
    if (!pipe.current || pipe.remaining-- <= 0) return;
    const location = /res:\/\/(.+?):(\d+)\b/.exec(value);
    if (location && known.has(location[1]) && Number.isSafeInteger(+location[2]) && +location[2] > 0) {
      Object.assign(pipe.current, { sourcePath: location[1], line: +location[2] });
      pipe.current = null;
    }
  }
  return {
    push({ stream, text }) {
      const pipe = pipes[stream];
      let from = 0, end;
      while ((end = text.indexOf('\n', from)) !== -1) {
        line(pipe, pipe.tail + text.slice(from, from + Math.min(end - from, 4096 - pipe.tail.length)));
        pipe.tail = '';
        from = end + 1;
      }
      pipe.tail += text.slice(from, from + 4096 - pipe.tail.length);
    },
    finish() {
      for (const pipe of Object.values(pipes)) {
        if (pipe.tail) line(pipe, pipe.tail);
        pipe.tail = '';
      }
      return count;
    },
  };
}
