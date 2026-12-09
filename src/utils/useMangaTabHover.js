import { useEffect, useRef, useState } from 'react';

const cardSelector = '[data-manga-tab-hover]';

export function useMangaTabHover(scope) {
  const [hover, setHover] = useState(null);
  const lastPointer = useRef(null);

  useEffect(() => {
    if (!scope) return undefined;

    let card = null;
    let mangaId = null;
    let blockedPoint = lastPointer.current;
    let frame = 0;
    const observer = new MutationObserver(checkPointer);

    function update(target) {
      const nextCard = target instanceof Element ? target.closest(cardSelector) : null;
      const nextMangaId = nextCard?.dataset.mangaTabHover || null;
      if (card === nextCard && mangaId === nextMangaId) return;

      if (nextCard && !card) {
        // A virtual row can disappear without a pointerout event.
        observer.observe(document.body, {
          subtree: true, childList: true, attributes: true, attributeFilter: ['data-manga-tab-hover']
        });
      } else if (!nextCard) {
        observer.disconnect();
      }

      card = nextCard;
      if (mangaId === nextMangaId) return;
      mangaId = nextMangaId;
      setHover(mangaId ? { scope, mangaId } : null);
    }

    function checkPointer() {
      if (!card || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const pointer = lastPointer.current;
        if (pointer && card) update(document.elementFromPoint(pointer.x, pointer.y));
      });
    }

    function handlePointer(event) {
      if (event.pointerType === 'touch') return;
      const { clientX: x, clientY: y } = event;
      if (blockedPoint && (event.type !== 'pointermove' || (blockedPoint.x === x && blockedPoint.y === y))) return;
      const wasBlocked = Boolean(blockedPoint);
      blockedPoint = null;
      if (event.type === 'pointerover' || wasBlocked) update(event.target);
      if (lastPointer.current?.x !== x || lastPointer.current?.y !== y) {
        lastPointer.current = { x, y };
      }
    }

    function clear() {
      // Replaced views can emit pointerover under a stationary pointer.
      blockedPoint = lastPointer.current;
      update(null);
    }

    function handleOut(event) {
      if (event.pointerType !== 'touch' && !blockedPoint) update(event.relatedTarget);
    }

    document.addEventListener('pointerover', handlePointer, true);
    document.addEventListener('pointermove', handlePointer, true);
    document.addEventListener('pointerout', handleOut, true);
    document.addEventListener('pointercancel', clear, true);
    document.addEventListener('scroll', checkPointer, true);
    window.addEventListener('resize', checkPointer);
    window.addEventListener('blur', clear);

    return () => {
      document.removeEventListener('pointerover', handlePointer, true);
      document.removeEventListener('pointermove', handlePointer, true);
      document.removeEventListener('pointerout', handleOut, true);
      document.removeEventListener('pointercancel', clear, true);
      document.removeEventListener('scroll', checkPointer, true);
      window.removeEventListener('resize', checkPointer);
      window.removeEventListener('blur', clear);
      cancelAnimationFrame(frame);
      observer.disconnect();
      setHover(null);
    };
  }, [scope]);

  return hover?.scope === scope ? hover.mangaId : null;
}
