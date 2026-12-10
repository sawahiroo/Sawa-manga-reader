export function desktopCsp() {
  let development = false;
  return {
    name: 'sawa-desktop-csp',
    configResolved(config) {
      development = config.command === 'serve';
    },
    transformIndexHtml() {
      const policy = [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-src 'none'",
        "form-action 'none'",
        development ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data: blob:",
        "img-src 'self' manga: data: blob: https: http:",
        development ? "connect-src 'self' manga: blob: ws://127.0.0.1:*" : "connect-src 'self' manga: blob:",
        "worker-src 'self' blob:"
      ].join('; ');
      return [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy } }];
    }
  };
}
