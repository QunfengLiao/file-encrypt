import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

// The skill renders the document; this local extension adds the requested
// persistent navigation, heading tracking and image viewer.
const dir = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(dir, '系统使用说明书.html');
const cli = path.join(os.homedir(), '.codex/skills/answer-me-with-html/scripts/am.mjs');
execFileSync(process.execPath, [cli, 'render', path.join(dir, 'manual.am'), '-o', output, '--no-open'], {stdio: 'inherit', cwd: path.resolve(dir, '../..')});
let html = fs.readFileSync(output, 'utf8');
const chapters = [];
const headings = [];
let current;
const text = value => value.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
const escape = value => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
html = html.replace(/<h([234])>([\s\S]*?)<\/h\1>/g, (original, level, content) => {
  const label = text(content);
  if (level === '2') {
    const number = Number(label.match(/^\d+/)?.[0]);
    current = {number, id: 'panel-' + String.fromCharCode(64 + number), label, topics: []};
    chapters.push(current);
    headings.push({id: current.id, label, level: 2});
    return `<h2 data-reader-target="${current.id}">${content}</h2>`;
  }
  if (!current) return original;
  const number = label.match(/^\d+(?:\.\d+)+/)?.[0];
  if (!number) return original;
  const entry = {id: 'section-' + number.replaceAll('.', '-'), label, level: Number(level)};
  current.topics.push(entry);
  headings.push(entry);
  return `<h${level} id="${entry.id}">${content}</h${level}>`;
});
if (chapters.length !== 7) throw new Error('Expected seven document chapters');
html = html.replace(/<section class="am-panel" id="panel-([A-G])">/g, (original, letter) => original.replace('>', ` data-reader-chapter="${letter.charCodeAt(0)-64}">`));
html = html.replace(/<span class="am-panel-id">([A-G])<\/span>/g, (_, letter) => `<span class="am-panel-id">${String(letter.charCodeAt(0)-64).padStart(2,'0')}</span>`);
html = html.replace(/<figure class="am-figure">([\s\S]*?)<\/figure>/g, (original, body) => {
  const cls = /alt="图[25]-/.test(body) ? 'am-figure manual-diagram' : 'am-figure';
  return `<figure class="${cls}">${body.replace('</figcaption>', '<button class="manual-figure-open" type="button">放大查看</button></figcaption>')}</figure>`;
});
const first = headings.find(h => h.level === 3) || headings[0];
const chapterLinks = chapters.map((c, i) => `<a class="manual-chapter-link" href="#${c.id}"${i === 0 ? ' aria-current="location"' : ''}><span class="manual-chapter-number">${String(c.number).padStart(2,'0')}</span><span>${escape(c.label.replace(/^\d+\s*/,''))}</span></a>`).join('');
const topicGroups = chapters.map((c,i) => `<div class="manual-topic-group" data-chapter="${c.id}"${i ? ' hidden' : ''}>${c.topics.map(t => `<a class="manual-topic-link" data-level="${t.level}" href="#${t.id}"${t.id===first.id ? ' aria-current="location"' : ''}>${escape(t.label)}</a>`).join('')}</div>`).join('');
const options = headings.map(t => `<option value="${t.id}"${t.id===first.id ? ' selected' : ''}>${escape(t.label)}</option>`).join('');
const navigation = `<aside class="manual-sidebar" aria-label="说明书导航"><div class="manual-brand"><span class="manual-brand-kicker">MEDILINK / USER GUIDE</span><strong>系统使用说明书</strong><small>V1.0 · 7章 · 角色与操作指南</small></div><nav class="manual-chapters" aria-label="章节目录">${chapterLinks}</nav><nav class="manual-topics" aria-label="当前章节小节"><p class="manual-topics-title">本章小节</p>${topicGroups}</nav><div class="manual-location"><span class="manual-location-label">正在阅读</span><p data-reader-current>${escape(first.label)}</p><div class="manual-progress-track"><span data-reader-progress></span></div><div class="manual-progress-label"><span data-reader-chapter>第 1 / 7 章</span><span data-reader-percent>0%</span></div></div></aside><div class="manual-breadcrumb"><label class="manual-breadcrumb-label" for="manual-mobile-select">当前位置</label><span class="manual-breadcrumb-current" data-reader-current>${escape(first.label)}</span><select class="manual-mobile-select" id="manual-mobile-select" aria-label="跳转章节或小节">${options}</select></div>`;
const dialog = `<dialog class="manual-image-viewer" aria-labelledby="manual-viewer-title"><div class="manual-viewer-toolbar"><h2 class="manual-viewer-title" id="manual-viewer-title">图件查看</h2><button type="button" data-viewer-zoom="0.8" aria-label="缩小图片">−</button><button type="button" data-viewer-zoom="1.25" aria-label="放大图片">＋</button><button type="button" data-viewer-fit>适应窗口</button><button type="button" data-viewer-close>关闭</button></div><div class="manual-viewer-canvas"><img alt=""></div></dialog>`;
html = html.replace('<body>', '<body class="manual-reader">' + navigation);
html = html.replace('</head>', '<style id="manual-reader-style">' + fs.readFileSync(path.join(dir,'reader.css'),'utf8') + '</style></head>');
html = html.replace('</body>', dialog + '<script id="manual-reader-runtime">' + fs.readFileSync(path.join(dir,'reader.js'),'utf8') + '</script></body>');
fs.writeFileSync(output, html);
console.log(`Reader ready: ${chapters.length} chapters, ${headings.length - chapters.length} topic anchors, ${[...html.matchAll(/class="manual-figure-open"/g)].length} figure viewers.`);
