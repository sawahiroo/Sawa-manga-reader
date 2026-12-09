import { memo, useEffect, useMemo, useRef } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import {
  CloseIcon,
  ClockIcon,
  LayoutGridIcon,
  PinIcon,
  PlayIcon,
  ScrollIcon
} from './Icons.jsx';

function sourceLabel(source) {
  if (source === 'manual') return 'Manuel';
  if (source === 'quick-add') return 'Ajout rapide';
  if (source === 'end-of-chapter') return 'Fin de chapitre';
  if (source === 'next-engine') return 'Suite détectée';
  return 'Lecture';
}

function QueueItemCard({ item, onOpenItem, onRemoveItem, onTogglePinned }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`queue-item-card ${isDragging ? 'queue-item-card-dragging' : ''} ${item.pinned ? 'queue-item-card-pinned' : ''}`}
    >
      <button
        type="button"
        className="queue-item-drag-handle"
        {...attributes}
        aria-label={`Réordonner ${item.title} — ${item.subtitle}`}
        {...listeners}
      >
        <GripVertical size={16} />
      </button>

      <div className="queue-item-main">
        <button type="button" className="queue-item-open" onClick={() => onOpenItem(item)}>
          <span className="queue-item-kind">{item.chapterId ? <ScrollIcon size={13} /> : <LayoutGridIcon size={13} />}</span>
          <span className="queue-item-copy" title={`${item.title} — ${item.subtitle}`}>
            <strong>{item.title}</strong>
            <small>{item.subtitle}</small>
          </span>
        </button>

        <div className="queue-item-meta">
          <span className="queue-item-source">{sourceLabel(item.displaySource)}</span>
          {item.deferredUntil ? (
            <span className="queue-item-deferred">
              <ClockIcon size={12} />
              Plus tard
            </span>
          ) : null}
        </div>
      </div>

      <div className="queue-item-actions">
        <button
          type="button"
          className={`queue-item-action ${item.pinned ? 'active' : ''}`}
          onClick={() => onTogglePinned(item)}
          aria-label="Épingler"
          aria-pressed={item.pinned}
          title={item.pinned ? 'Désépingler' : 'Épingler'}
        >
          <PinIcon size={13} />
        </button>
        <button type="button" className="queue-item-action" onClick={() => onOpenItem(item)} title="Ouvrir">
          <PlayIcon size={13} />
        </button>
        <button type="button" className="queue-item-action danger" onClick={() => onRemoveItem(item)} title="Retirer">
          <CloseIcon size={13} />
        </button>
      </div>
    </article>
  );
}

function ReadingQueueDrawer({
  open = false,
  items = [],
  onClose,
  onOpenItem,
  onRemoveItem,
  onTogglePinned,
  onReorderItems,
  blocked = false
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const orderedItemIds = useMemo(() => items.map((item) => item.key), [items]);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    closeButtonRef.current?.focus();
    return () => {
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  function handleDragEnd(event) {
    const { active, over } = event;
    if (!active?.id || !over?.id || active.id === over.id) return;
    const oldIndex = items.findIndex((item) => item.key === active.id);
    const newIndex = items.findIndex((item) => item.key === over.id);
    if (oldIndex === -1 || newIndex === -1 || items[oldIndex].pinned !== items[newIndex].pinned) return;
    onReorderItems?.(arrayMove(items, oldIndex, newIndex));
  }

  function keepFocusInDrawer(event) {
    if (event.key !== 'Tab') return;
    const buttons = event.currentTarget.querySelectorAll('button:not(:disabled)');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const boundary = event.shiftKey ? first : last;
    if (document.activeElement === boundary) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  return (
    <div className={`queue-drawer-layer ${open ? 'open' : ''}`} aria-hidden={!open} inert={open ? undefined : ''}>
      <button type="button" className="queue-drawer-scrim" onClick={onClose} aria-label="Fermer la file d’attente" tabIndex={-1} />
      <aside id="reading-queue" className={`queue-drawer ${open ? 'open' : ''}`} role="dialog" aria-modal={open || undefined} aria-labelledby="reading-queue-title" onKeyDown={keepFocusInDrawer}>
        <div className="queue-drawer-head">
          <div>
            <h3 id="reading-queue-title">File d’attente</h3>
            {!blocked && items.length > 0 && <p>{items.length} élément{items.length > 1 ? 's' : ''} en attente</p>}
          </div>
          <button type="button" className="ghost-button queue-drawer-close" ref={closeButtonRef} onClick={onClose} aria-label="Fermer"><CloseIcon size={16} /></button>
        </div>

        {blocked ? (
          <div className="queue-drawer-empty">
            <strong>Session neutralisée</strong>
            <span>Déverrouille le Coffre pour retrouver ta file d’attente.</span>
          </div>
        ) : items.length === 0 ? (
          <div className="queue-drawer-empty">
            <strong>Rien à lire pour le moment</strong>
            <span>Ajoute un manga ou un chapitre depuis son menu.</span>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={orderedItemIds} strategy={verticalListSortingStrategy}>
              <div className="queue-drawer-list">
                {items.map((item) => (
                  <QueueItemCard
                    key={item.key}
                    item={item}
                    onOpenItem={onOpenItem}
                    onRemoveItem={onRemoveItem}
                    onTogglePinned={onTogglePinned}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </aside>
    </div>
  );
}

export default memo(ReadingQueueDrawer);
