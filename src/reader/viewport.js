export function readViewport(root) {
  const height = Math.max(0, Number(root?.clientHeight) || 0);
  const limit = Math.max(0, (Number(root?.scrollHeight) || 0) - height);
  const top = Math.max(0, Number(root?.scrollTop) || 0);
  return { top, height, limit, ratio: limit > 0 ? Math.min(1, top / limit) : 0 };
}

export function isWebtoonAtEnd(element) {
  const { top, height, limit } = readViewport(element);
  return height > 0 && limit - top <= 2;
}

export function viewportStep({ top, limit }, direction, distance) {
  return Math.max(0, Math.min(limit, top + direction * distance));
}

export function scrollWebtoonWithCommand(root, direction, amount) {
  const viewport = readViewport(root);
  const distance = amount === 'small' ? 72 : Math.max(120, viewport.height * 0.85);
  const top = viewportStep(viewport, direction, distance);
  if (Math.abs(top - viewport.top) < 1) return false;
  root.scrollTo({ top, behavior: 'instant' });
  return true;
}

export function pageTop(root, page) {
  return root.scrollTop + page.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientTop;
}

function pageBefore(root, pages, top) {
  let start = 0;
  let end = pages.length;
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    if (pageTop(root, pages[middle]) <= top) start = middle + 1;
    else end = middle;
  }
  return Math.max(0, start - 1);
}

export function measureWebtoon(root, pages, visiblePageIndex) {
  const { top, ratio } = readViewport(root);
  const anchor = pages[pageBefore(root, pages, top)];
  const anchorPageIndex = Number(anchor?.dataset.pageIndex ?? 0);
  return { top, ratio, atEnd: isWebtoonAtEnd(root), anchorPageIndex,
    pageIndex: visiblePageIndex ?? anchorPageIndex,
    intraPageOffset: anchor ? Math.max(0, top - pageTop(root, anchor)) : 0 };
}

export function measureLeadingPage(root, pages) {
  if (!pages.length) return null;
  const anchor = root.scrollTop + 120;
  const index = pageBefore(root, pages, anchor);
  const next = pages[index + 1];
  const best = next && pageTop(root, next) - anchor < anchor - pageTop(root, pages[index]) ? next : pages[index];
  return Number(best.dataset.pageIndex);
}
