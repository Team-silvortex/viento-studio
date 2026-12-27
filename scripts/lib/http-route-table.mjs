// Compile application-owned HTTP methods once. This lookup holds no
// editor, request or service object. The router applies policy and only
// then dispatches with the live context.
export function registerHttpRoutes(...groups) {
  const routes = new Map();
  for (const group of groups) {
    for (const [path, methods] of Object.entries(group)) {
      if (routes.has(path)) throw Error('Duplicate HTTP route ' + path);
      const handlers = Object.create(null);
      for (const [method, handler] of Object.entries(methods)) {
        if (!/^[A-Z]+$/.test(method) || typeof handler !== 'function') {
          throw Error('Invalid HTTP handler for ' + method + ' ' + path);
        }
        handlers[method] = handler;
      }
      if (!Object.keys(handlers).length) throw Error('Empty HTTP route ' + path);
      routes.set(path, Object.freeze(handlers));
    }
  }
  return pathname => routes.get(pathname);
}
