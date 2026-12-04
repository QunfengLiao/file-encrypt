import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = fileURLToPath(new URL('./', import.meta.url));
const repo = fileURLToPath(new URL('../', import.meta.url));
const cli = join(homedir(), '.codex/skills/answer-me-with-html/scripts/am.mjs');
const render = (source, output) => execFileSync(process.execPath,
  [cli, 'render', join(docs, source), '-o', join(docs, output), '--no-open'],
  { cwd: repo, stdio: 'inherit' });

// Keep the project reader's fixed navigation instead of the generated hover rail.
function followReadingPosition() {
  const links = [...document.querySelectorAll('.manual-chapter-link')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  const bar = document.querySelector('.manual-breadcrumb');
  const label = bar.querySelector('.manual-breadcrumb-current');
  const select = bar.querySelector('select');
  let frame;
  const mark = () => {
    const readingLine = bar.getBoundingClientRect().bottom + 35;
    const current = sections.reduce((active, section, i) =>
      section.getBoundingClientRect().top <= readingLine ? i : active, 0);
    links.forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    label.textContent = links[current].textContent;
    select.value = sections[current].id;
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(mark);
  };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  addEventListener('hashchange', schedule);
  select.addEventListener('change', () => { location.hash = select.value; });
  document.fonts?.ready.then(schedule);
  mark();
}

const page = 'html/kp-abe-integration.html';
render('html/kp-abe-integration.am', page);
const output = join(docs, page);
const html = readFileSync(output, 'utf8');
const outline = /<nav class="am-toc"[^>]*>[\s\S]*?<\/nav>/;
const chapters = [...(html.match(outline)?.[0] ?? '').matchAll(/<a href="#(panel-[^"]+)">([^<]+)<\/a>/g)];
if (chapters.length < 3) throw new Error('The generated document has no section outline.');

const links = chapters.map(([, id, title], i) =>
  `<a class="manual-chapter-link" href="#${id}"${i === 0 ? ' aria-current="location"' : ''}>${title}</a>`).join('');
const options = chapters.map(([, id, title]) => `<option value="${id}">${title}</option>`).join('');
const navigation = `<aside class="manual-sidebar" aria-label="方案目录"><div class="manual-brand"><span class="manual-brand-kicker">MEDILINK / DESIGN</span><strong>KP-ABE 集成方案</strong><small>加密归档与授权调阅</small></div><nav class="manual-chapters" aria-label="章节目录">${links}</nav></aside><div class="manual-breadcrumb"><label class="manual-breadcrumb-label" for="design-section">当前位置</label><span class="manual-breadcrumb-current">${chapters[0][2]}</span><select class="manual-mobile-select" id="design-section" aria-label="跳转章节">${options}</select></div>`;
const styles = readFileSync(join(docs, 'user-manual/reader.css'), 'utf8');
const runtime = `(${followReadingPosition.toString().replace(/\r\n?/g, '\n')})();`;
const hash = createHash('sha256').update(runtime).digest('base64');
writeFileSync(output, html.replace(/(script-src [^;"]+);/, `$1 'sha256-${hash}';`)
  .replace(outline, '')
  .replace('<body>', () => '<body class="manual-reader">' + navigation)
  .replace('</head>', () => `<style id="project-reader-style">${styles}</style></head>`)
  .replace('</body>', () => `<script>${runtime}</script></body>`));

render('index.am', 'index.html');
