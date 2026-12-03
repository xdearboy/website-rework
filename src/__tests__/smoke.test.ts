import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

describe('Smoke tests — build artifacts', () => {
  it('dist/index.html exists after build', () => {
    expect(fs.existsSync(path.resolve('dist/index.html'))).toBe(true)
  })

  it('dist/assets/ contains hashed JS and CSS files', () => {
    const assetsDir = path.resolve('dist/assets')
    expect(fs.existsSync(assetsDir)).toBe(true)
    const files = fs.readdirSync(assetsDir)
    const jsFiles = files.filter((f) => f.endsWith('.js') && /-[\w]{6,}\.js$/.test(f))
    const cssFiles = files.filter((f) => f.endsWith('.css') && /-[\w]{6,}\.css$/.test(f))
    expect(jsFiles.length).toBeGreaterThan(0)
    expect(cssFiles.length).toBeGreaterThan(0)
  })

  it('public/blog-manifest.json is valid JSON with posts array', () => {
    const manifestPath = path.resolve('public/blog-manifest.json')
    expect(fs.existsSync(manifestPath)).toBe(true)
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    expect(Array.isArray(manifest.posts)).toBe(true)
  })

  it('nginx.conf uses non-privileged port, try_files, and Cache-Control', () => {
    const nginxConf = fs.readFileSync(path.resolve('nginx.conf'), 'utf8');
    expect(nginxConf).toContain('listen 8080');
    expect(nginxConf).toContain('pid /tmp/nginx.pid');
    expect(nginxConf).toContain('try_files');
    expect(nginxConf).toContain('Cache-Control');
  });

  it('Dockerfile uses hardened multi-stage build for web and api images', () => {
    const dockerfile = fs.readFileSync(path.resolve('Dockerfile'), 'utf8');
    expect(dockerfile).toContain('AS frontend-builder');
    expect(dockerfile).toContain('AS web');
    expect(dockerfile).toContain('AS api');
    expect(dockerfile).toContain('USER 101');
    expect(dockerfile).toContain('USER bun');
    expect(dockerfile).toContain('EXPOSE 8080');
    expect(dockerfile).toContain('COPY --from=frontend-builder');
    expect(dockerfile).toContain('CMD ["bun", "src/server/index.ts"]');
  });

  it('chart templates exist and define hardened split web and api containers', () => {
    const deploymentPath = path.resolve('werf/chart/templates/deployment.yaml');
    expect(fs.existsSync(deploymentPath)).toBe(true);
    const deployment = fs.readFileSync(deploymentPath, 'utf8');
    expect(deployment).toContain('$.Values.werf.image.web');
    expect(deployment).toContain('$.Values.werf.image.api');
    expect(deployment).toContain('automountServiceAccountToken: false');
    expect(deployment).toContain('runAsNonRoot: true');
    expect(deployment).toContain('readOnlyRootFilesystem: true');
    expect(fs.existsSync(path.resolve('werf/chart/templates/service.yaml'))).toBe(true);
    expect(fs.existsSync(path.resolve('werf/chart/templates/ingress.yaml'))).toBe(true);
    expect(fs.existsSync(path.resolve('werf/chart/templates/hpa.yaml'))).toBe(true);
  });

  it('per-route OG images and JSON-LD meta are wired into built HTML', () => {
    expect(fs.existsSync(path.resolve('public/og/wishlist.png'))).toBe(true);
    const wishlistHtml = fs.readFileSync(path.resolve('dist/wishlist/index.html'), 'utf8');
    expect(wishlistHtml).toContain('https://d3vo.ru/og/wishlist.png');
    expect(wishlistHtml).toContain('application/ld+json');
  });

  it('ingress.yaml uses haproxy ingressClassName', () => {
    const ingress = fs.readFileSync(path.resolve('werf/chart/templates/ingress.yaml'), 'utf8');
    expect(ingress).toContain('ingressClassName: haproxy');
    expect(ingress).toContain('tls:');
  });

  it('GitHub Actions workflow verifies Postgres schema and Docker builds', () => {
    expect(fs.existsSync(path.resolve('scripts/verify-db.ts'))).toBe(true);
    expect(fs.existsSync(path.resolve('.github/workflows/deploy.yml'))).toBe(true);
    const workflow = fs.readFileSync(path.resolve('.github/workflows/deploy.yml'), 'utf8');
    expect(workflow).toContain('ghcr.io');
    expect(workflow).toContain('kubectl');
    expect(workflow).toContain('verify-db.ts');
    expect(workflow).toContain('docker build --target api');
  });
})
