export function example(title, operation, args, page = false) {
  // Named runtime inputs are text. Keep typed numbers and booleans in the program.
  const inputs = Object.fromEntries(Object.entries(args).filter(([, value]) => typeof value === 'string'));
  const params = Object.keys(inputs).map(key => key + ': string').join(', ');
  const call = Object.entries(args).map(([key, value]) => key + ': ' + (typeof value === 'string' ? key : value));
  if (page) call.push('offset: 0');
  return { title, source: `fn main(${params}) = studio.${operation}(${call.join(', ')})`,
    arguments: JSON.stringify(inputs, null, 2) };
}
