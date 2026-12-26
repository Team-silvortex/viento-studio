import { declarationProviders } from '../../engine/source-declarations.mjs';
import { jsonLanguage } from './json-language.mjs';
import { typescriptLanguage } from './typescript-language.mjs';
import { clangdLanguage, rustLanguage } from './stdio-language.mjs';

// Environment choices are captured once when the owner opens the session.
// Neither a project nor an HTTP request can register an executable or library.
export const nodeLanguages = (env = process.env) => [
  ...declarationProviders, jsonLanguage, typescriptLanguage(env.VIENTO_TYPESCRIPT_LIB),
  clangdLanguage(env.VIENTO_CLANGD), rustLanguage(env.VIENTO_RUST_ANALYZER),
].filter(Boolean);
