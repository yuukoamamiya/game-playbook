import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

type ReviewImageProps = {
  src: string;
  alt?: string;
  group: string;
};

type LightboxItem = {
  src: string;
  alt: string;
};

function escapeAttributeSelector(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

export default function ReviewImage({src, alt = '', group}: ReviewImageProps): React.ReactElement {
  const [items, setItems] = useState<LightboxItem[]>([]);
  const [index, setIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const open = useCallback(() => {
    const escapedGroup = escapeAttributeSelector(group);
    const nodes = Array.from(
      document.querySelectorAll<HTMLImageElement>(`img[data-review-group="${escapedGroup}"]`),
    );
    if (nodes.length === 0) return;
    const list = nodes.map((node) => ({
      src: node.getAttribute('src') ?? '',
      alt: node.getAttribute('alt') ?? '',
    }));
    const found = nodes.findIndex((node) => node.getAttribute('src') === src);
    setItems(list);
    setIndex(found >= 0 ? found : 0);
  }, [group, src]);

  const close = useCallback(() => {
    setItems([]);
    // 关闭后把焦点还给触发按钮，键盘用户不会掉到页面开头。
    triggerRef.current?.focus();
  }, []);

  const step = useCallback((delta: number) => {
    setIndex((current) => {
      if (items.length < 2) return current;
      return (current + delta + items.length) % items.length;
    });
  }, [items.length]);

  useEffect(() => {
    if (items.length === 0) return undefined;
    // Move focus into the dialog and mark the page root inert so keyboard and
    // screen-reader users stay inside the lightbox.
    const appRoot = document.getElementById('__docusaurus') as (HTMLElement & {inert?: boolean}) | null;
    const previousInert = appRoot?.inert ?? false;
    if (appRoot) appRoot.inert = true;

    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
      if (event.key !== 'Tab') return;

      const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], [tabindex]:not([tabindex="-1"])',
      ) ?? [])].filter((element) => !element.hasAttribute('disabled'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (appRoot) appRoot.inert = previousInert;
    };
  }, [close, items.length, step]);

  const current = items[index];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="review-image-button"
        aria-haspopup="dialog"
        aria-label={alt || '查看插图'}
        onClick={open}
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          data-review-group={group}
          className="review-image"
        />
      </button>
      {current && typeof document !== 'undefined' && createPortal(
        <div
          ref={dialogRef}
          className="review-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="插图预览"
          onClick={close}
        >
          <button
            ref={closeButtonRef}
            type="button"
            className="review-lightbox__close"
            aria-label="关闭"
            onClick={(event) => {
              event.stopPropagation();
              close();
            }}
          >
            ×
          </button>
          {items.length > 1 && (
            <button
              type="button"
              className="review-lightbox__nav review-lightbox__nav--prev"
              aria-label="上一张"
              onClick={(event) => {
                event.stopPropagation();
                step(-1);
              }}
            >
              ‹
            </button>
          )}
          <figure className="review-lightbox__figure" onClick={(event) => event.stopPropagation()}>
            <img src={current.src} alt={current.alt} />
            {current.alt && <figcaption>{current.alt}</figcaption>}
            {items.length > 1 && (
              <span className="review-lightbox__counter">{index + 1} / {items.length}</span>
            )}
          </figure>
          {items.length > 1 && (
            <button
              type="button"
              className="review-lightbox__nav review-lightbox__nav--next"
              aria-label="下一张"
              onClick={(event) => {
                event.stopPropagation();
                step(1);
              }}
            >
              ›
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
