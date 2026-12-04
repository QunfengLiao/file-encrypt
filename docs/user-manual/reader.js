(() => {
  'use strict';
  const root = document.documentElement;
  const chapterLinks = [...document.querySelectorAll('.manual-chapter-link')];
  const topicLinks = [...document.querySelectorAll('.manual-topic-link')];
  const groups = [...document.querySelectorAll('.manual-topic-group')];
  const headings = [...document.querySelectorAll('.am-panel-head h2, .am-panel-body h3, .am-panel-body h4')];
  const mobileSelect = document.querySelector('.manual-mobile-select');
  const currentLabels = [...document.querySelectorAll('[data-reader-current]')];
  const chapterLabel = document.querySelector('[data-reader-chapter]');
  const progress = document.querySelector('[data-reader-progress]');
  const percent = document.querySelector('[data-reader-percent]');
  let positions = [];
  let activeId = '';
  let pending = false;

  function measure() {
    positions = headings.map(heading => ({
      heading,
      id: heading.dataset.readerTarget || heading.id,
      chapter: heading.closest('.am-panel').id,
      top: heading.getBoundingClientRect().top + window.scrollY
    }));
    schedule();
  }
  function update() {
    pending = false;
    const offset = window.scrollY + (window.innerWidth <= 760 ? 145 : 108);
    let active = positions[0];
    for (const position of positions) {
      if (position.top > offset) break;
      active = position;
    }
    if (!active) return;
    if (activeId !== active.id) {
      activeId = active.id;
      chapterLinks.forEach(link => {
        if (link.getAttribute('href') === '#' + active.chapter) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      topicLinks.forEach(link => {
        if (link.getAttribute('href') === '#' + active.id) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      groups.forEach(group => group.hidden = group.dataset.chapter !== active.chapter);
      currentLabels.forEach(label => label.textContent = active.heading.textContent);
      chapterLabel.textContent = '第 ' + active.heading.closest('.am-panel').dataset.readerChapter + ' / 7 章';
      mobileSelect.value = active.id;
      const selected = topicLinks.find(link => link.getAttribute('href') === '#' + active.id);
      if (selected) {
        const scroller = document.querySelector('.manual-topics');
        const a = selected.getBoundingClientRect();
        const b = scroller.getBoundingClientRect();
        if (a.top < b.top + 44) scroller.scrollTop -= b.top + 44 - a.top;
        else if (a.bottom > b.bottom - 12) scroller.scrollTop += a.bottom - b.bottom + 12;
      }
    }
    const available = Math.max(1, root.scrollHeight - window.innerHeight);
    const value = Math.max(0, Math.min(100, Math.round(window.scrollY / available * 100)));
    progress.style.width = value + '%';
    percent.textContent = value + '%';
  }
  function schedule() {
    if (!pending) { pending = true; requestAnimationFrame(update); }
  }
  window.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.querySelector('.am-doc'));
  document.fonts?.ready.then(measure);
  mobileSelect.addEventListener('change', () => {
    const target = document.getElementById(mobileSelect.value);
    if (target) { target.scrollIntoView({block: 'start'}); history.replaceState(null, '', '#' + target.id); }
  });
  const requested = decodeURIComponent(window.location.hash.slice(1));
  if (requested) document.getElementById(requested)?.scrollIntoView({block: 'start'});
  measure();

  const viewer = document.querySelector('.manual-image-viewer');
  const image = viewer.querySelector('img');
  const canvas = viewer.querySelector('.manual-viewer-canvas');
  let width = 0;
  let opener;
  const fit = () => {
    width = Math.min(image.naturalWidth || 1200, canvas.clientWidth - 48);
    image.style.width = Math.max(120, width) + 'px';
    canvas.scrollTop = 0;
    canvas.scrollLeft = 0;
  };
  image.addEventListener('load', fit);
  document.querySelectorAll('.manual-figure-open').forEach(button => button.addEventListener('click', () => {
    const original = button.closest('figure').querySelector('img');
    opener = button;
    viewer.querySelector('.manual-viewer-title').textContent = original.alt;
    image.alt = original.alt;
    image.src = original.src;
    viewer.showModal();
    requestAnimationFrame(fit);
  }));
  viewer.querySelector('[data-viewer-close]').addEventListener('click', () => viewer.close());
  viewer.querySelector('[data-viewer-fit]').addEventListener('click', fit);
  viewer.querySelectorAll('[data-viewer-zoom]').forEach(button => button.addEventListener('click', () => {
    width = Math.max(180, Math.min(6000, width * Number(button.dataset.viewerZoom)));
    image.style.width = width + 'px';
  }));
  viewer.addEventListener('close', () => opener?.focus({preventScroll: true}));
})();
