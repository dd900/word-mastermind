# Frontend stays Vue 2 global build, with no CDN and no build pipeline

The entire frontend is three static files served by Fastify. To make it work offline and on phones, we self-host Vue 2 and do UI work in plain CSS (custom properties, grid, inline SVG); the Bootstrap, Bootstrap Icons, and Vue CDN links are removed. Vue 2 is past end of life, but replacing it mid-redesign would turn a feature release into a rewrite, so migrating off Vue 2 is tracked separately.

## Considered Options

- **Migrate to Vue 3 or a build pipeline now**: bigger change, touches every file; deferred.
- **Keep Bootstrap and restyle on top of it**: fighting the framework's styles for a custom look, and it is a CDN dependency.
