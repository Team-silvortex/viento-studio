import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createError } from '../../engine/service-error.mjs';
import { filmOutputDirectory, publishFilmOutput } from './film-output.mjs';

const formats = {
  render: { extension: '.mp4', prefix: '.viento-film-', fileName: 'movie.mp4' },
  delivery: { extension: '.zip', prefix: '.viento-delivery-', fileName: 'delivery.zip' },
};
const usage = kind => 'Use --root <workspace> --episode <registered UUID> --output <new'
  + formats[kind].extension + '> outside the workspace.';

export async function filmOutputOptions(kind, argv, signal) {
  const invalid = () => createError(400, usage(kind), {}, 'film_' + kind + '_invalid');
  const exists = () => createError(409, 'Choose a new output file.', {}, 'film_' + kind + '_exists');
  const { values, tokens } = parseArgs({ args: argv, strict: true, tokens: true, options: {
    root: { type: 'string' }, episode: { type: 'string' }, output: { type: 'string' },
  } });
  if (tokens.length !== 3 || !values.root || !values.episode || !values.output
    || path.extname(values.output).toLowerCase() !== formats[kind].extension) throw invalid();
  signal?.throwIfAborted();
  const root = await fs.realpath(values.root);
  const directory = async candidate => {
    try { return await filmOutputDirectory(root, candidate, invalid); }
    catch (error) {
      if (kind === 'delivery') throw invalid();
      throw error;
    }
  };
  const parent = await directory(path.dirname(path.resolve(values.output)));
  const output = path.join(parent, path.basename(values.output));
  try { await fs.lstat(output); throw exists(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }

  async function publish(download) {
    signal?.throwIfAborted();
    if (await directory(parent) !== parent) throw invalid();
    try { return await publishFilmOutput(output, formats[kind], download, signal); }
    catch (error) {
      if (error.code === 'EEXIST') throw exists();
      throw error;
    }
  }
  return { root, episodeObjectId: values.episode, output, publish };
}

export async function runFilmOutputCli(url, kind, run) {
  if (!process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(url)) return;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.on('SIGINT', cancel);
  process.on('SIGTERM', cancel);
  try {
    const result = await run(process.argv.slice(2), { signal: controller.signal });
    console.log(JSON.stringify(result));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    const invalid = 'film_' + kind + '_invalid';
    // AbortSignal.throwIfAborted() can throw a DOMException with a numeric code.
    const parseError = typeof error.code === 'string' && error.code.startsWith('ERR_PARSE_ARGS');
    const code = error.errorCode || (parseError ? invalid : 'film_' + kind + '_failed');
    console.log(JSON.stringify({ ok: false, status: controller.signal.aborted ? 'cancelled' : 'failed',
      errorCode: code, ...(code === invalid && { error: usage(kind) }) }));
    process.exitCode = 1;
  } finally {
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
  }
}
