import { useEffect, useRef, useState } from "react";

export interface ViewTransform {
  x: number;
  y: number;
  k: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Point {
  x: number;
  y: number;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;
const FIT_PADDING = 48;

// Pointer-downs on these keep their normal behavior instead of starting a pan.
const INTERACTIVE_SELECTOR =
  "button, a, input, textarea, select, label, [role='switch'], [role='menuitem'], [data-no-pan]";

const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

/** Scales by `factor` while keeping the viewport point `at` fixed on screen. */
const zoomAround = (t: ViewTransform, at: Point, factor: number): ViewTransform => {
  const k = clampZoom(t.k * factor);
  const ratio = k / t.k;
  return { k, x: at.x - (at.x - t.x) * ratio, y: at.y - (at.y - t.y) * ratio };
};

/**
 * Pan (drag), zoom (wheel / pinch) for a viewport element.
 * The content is expected to be drawn with `translate(x, y) scale(k)` and origin at top-left.
 */
export function usePanZoom(viewportRef: React.RefObject<HTMLDivElement | null>) {
  const [transform, setTransform] = useState<ViewTransform>({ x: 0, y: 0, k: 1 });
  const [isPanning, setIsPanning] = useState(false);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; mid: Point } | null>(null);

  const toLocal = (clientX: number, clientY: number): Point => {
    const rect = viewportRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  // Wheel needs a non-passive native listener to stop the page from scrolling.
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const lineScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      // Trackpad pinch arrives as ctrl+wheel with small deltas; give it more sensitivity.
      const sensitivity = event.ctrlKey ? 0.01 : 0.0015;
      const factor = Math.exp(-event.deltaY * lineScale * sensitivity);
      setTransform((t) => zoomAround(t, at, factor));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [viewportRef]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = viewportRef.current;
    const target = event.target as Element;
    // React bubbles events through portals (dialogs, menus); ignore anything not physically inside.
    if (!element || !element.contains(target)) return;
    if (target.closest(INTERACTIVE_SELECTOR)) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    element.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, toLocal(event.clientX, event.clientY));
    pinch.current = null;
    setIsPanning(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const current = toLocal(event.clientX, event.clientY);
    pointers.current.set(event.pointerId, current);

    if (pointers.current.size === 1) {
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;
      setTransform((t) => ({ ...t, x: t.x + dx, y: t.y + dy }));
      return;
    }

    const [a, b] = [...pointers.current.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const last = pinch.current;
    pinch.current = { distance, mid };
    if (!last || last.distance === 0) return;

    const factor = distance / last.distance;
    setTransform((t) => {
      const zoomed = zoomAround(t, last.mid, factor);
      return { ...zoomed, x: zoomed.x + mid.x - last.mid.x, y: zoomed.y + mid.y - last.mid.y };
    });
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    pinch.current = null;
    if (pointers.current.size === 0) setIsPanning(false);
  };

  const zoomBy = (factor: number) => {
    const element = viewportRef.current;
    if (!element) return;
    const center = { x: element.clientWidth / 2, y: element.clientHeight / 2 };
    setTransform((t) => zoomAround(t, center, factor));
  };

  const fitBounds = (bounds: Bounds) => {
    const element = viewportRef.current;
    if (!element) return;
    const width = Math.max(1, bounds.maxX - bounds.minX);
    const height = Math.max(1, bounds.maxY - bounds.minY);
    const k = clampZoom(Math.min(
      (element.clientWidth - FIT_PADDING * 2) / width,
      (element.clientHeight - FIT_PADDING * 2) / height,
      1,
    ));
    setTransform({
      k,
      x: (element.clientWidth - width * k) / 2 - bounds.minX * k,
      y: (element.clientHeight - height * k) / 2 - bounds.minY * k,
    });
  };

  return {
    transform,
    isPanning,
    zoomBy,
    fitBounds,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  };
}
