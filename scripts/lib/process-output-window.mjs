// A long-lived child has one byte allowance across both pipes. Reclaiming log
// storage never adds credit, and advancing the clock never changes the log.
export function createProcessOutputWindow(limit, { bytesPerSecond, preserveLine, contextLines }, now = () => performance.now()) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(bytesPerSecond) || bytesPerSecond < 1
    || typeof preserveLine !== 'function' || !Number.isSafeInteger(contextLines) || contextLines < 0) {
    throw new TypeError('Invalid process output window');
  }
  const streams = { stdout: { text: '', bytes: 0 }, stderr: { text: '', bytes: 0 } };
  let credit = limit, last = now(), total = 0, full = false;
  const retained = () => streams.stdout.bytes + streams.stderr.bytes;

  // Compact in batches. Never turn the suffix of a partial line into a new
  // diagnostic, or detach an error from its following source location.
  function discard(pipe, target) {
    let from = 0, start = 0, next, protectedLines = 0, removed = 0;
    const keep = [];
    while (removed < target && (next = pipe.text.indexOf('\n', start)) !== -1) {
      const line = pipe.text.slice(start, next);
      if (preserveLine(line)) protectedLines = contextLines;
      else if (protectedLines) protectedLines--;
      else {
        if (start !== from) keep.push(pipe.text.slice(from, start));
        from = next + 1;
        removed += Buffer.byteLength(line) + 1;
      }
      start = next + 1;
    }
    if (removed) {
      keep.push(pipe.text.slice(from));
      pipe.text = keep.join('');
      pipe.bytes -= removed;
    }
  }

  return {
    take(bytes) {
      if (full) return 0;
      const time = now();
      credit = Math.min(limit, credit + Math.max(0, time - last) * bytesPerSecond / 1000);
      last = Math.max(time, last);
      const accepted = Math.min(bytes, Math.floor(credit));
      credit -= accepted;
      if (accepted < bytes) full = true;
      return accepted;
    },
    append(stream, text) {
      const pipe = streams[stream], size = Buffer.byteLength(text);
      total += size;
      pipe.text += text;
      pipe.bytes += size;
      if (retained() <= limit) return true;
      const goal = Math.floor(limit * 0.75);
      const ordered = [streams.stdout, streams.stderr].sort((a, b) => b.bytes - a.bytes);
      for (const item of ordered) {
        if (retained() <= goal) break;
        discard(item, retained() - goal);
      }
      if (retained() <= limit) return true;
      // An unbroken line or diagnostic context exhausted the whole window.
      // Fail the phase instead of losing evidence and reporting success.
      full = true;
      const end = pipe.bytes - (retained() - limit);
      const buffer = Buffer.from(pipe.text);
      let cut = Math.max(0, end);
      while (cut && (buffer[cut] & 0xc0) === 0x80) cut--;
      pipe.text = buffer.toString('utf8', 0, cut);
      pipe.bytes = cut;
      return false;
    },
    result() {
      return { stdout: streams.stdout.text, stderr: streams.stderr.text,
        outputRetention: { unit: 'utf8-bytes', limit, total, retained: retained(), dropped: total - retained(), bytesPerSecond } };
    },
  };
}
