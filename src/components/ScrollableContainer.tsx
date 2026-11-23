import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

interface ScrollableContainerProps {
  children: React.ReactNode;
  direction?: 'horizontal' | 'vertical' | 'both';
  maxHeightClass?: string;
  className?: string;
  scrollStepPx?: number;
}

export const ScrollableContainer: React.FC<ScrollableContainerProps> = ({
  children,
  direction = 'both',
  maxHeightClass = 'max-h-[65vh]',
  className = '',
  scrollStepPx = 200,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  const [scrollState, setScrollState] = useState({
    hasHorizontal: false,
    hasVertical: false,
    canLeft: false,
    canRight: false,
    canUp: false,
    canDown: false,
  });

  const updateScrollState = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    setScrollState({
      hasHorizontal: maxScrollLeft > 2,
      hasVertical: maxScrollTop > 2,
      canLeft: el.scrollLeft > 2,
      canRight: el.scrollLeft < maxScrollLeft - 2,
      canUp: el.scrollTop > 2,
      canDown: el.scrollTop < maxScrollTop - 2,
    });
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = viewportRef.current;
    if (!el) return;

    const resizeObs = new ResizeObserver(() => updateScrollState());
    resizeObs.observe(el);
    if (el.firstElementChild) {
      resizeObs.observe(el.firstElementChild);
    }

    const mutObs = new MutationObserver(() => updateScrollState());
    mutObs.observe(el, { childList: true, subtree: true });

    window.addEventListener('resize', updateScrollState);
    return () => {
      resizeObs.disconnect();
      mutObs.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [updateScrollState]);

  const stopHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const stepScroll = useCallback(
    (dx: number, dy: number, smooth = true) => {
      const el = viewportRef.current;
      if (!el) return;
      el.scrollBy({
        left: dx,
        top: dy,
        behavior: smooth ? 'smooth' : 'auto',
      });
    },
    []
  );

  const startHold = (dx: number, dy: number) => {
    stopHold();
    stepScroll(dx, dy, true);
    holdTimerRef.current = window.setInterval(() => {
      stepScroll(dx * 0.55, dy * 0.55, false);
    }, 95);
  };

  if (direction === 'horizontal') {
    return (
      <div className={`flex items-center gap-1.5 min-w-0 w-full ${className}`}>
        {scrollState.hasHorizontal && (
          <button
            type="button"
            disabled={!scrollState.canLeft}
            onPointerDown={() => startHold(-scrollStepPx, 0)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                stepScroll(-scrollStepPx, 0);
              }
            }}
            aria-label="Scroll left"
            title="Scroll left"
            className="shrink-0 w-7 h-7 flex items-center justify-center bg-[#12161F] hover:bg-[#1C2331] border border-[#262D3B] rounded text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <div
          ref={viewportRef}
          onScroll={updateScrollState}
          className="flex-1 min-w-0 overflow-x-auto"
        >
          {children}
        </div>

        {scrollState.hasHorizontal && (
          <button
            type="button"
            disabled={!scrollState.canRight}
            onPointerDown={() => startHold(scrollStepPx, 0)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                stepScroll(scrollStepPx, 0);
              }
            }}
            aria-label="Scroll right"
            title="Scroll right"
            className="shrink-0 w-7 h-7 flex items-center justify-center bg-[#12161F] hover:bg-[#1C2331] border border-[#262D3B] rounded text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  const showVerticalRail =
    (direction === 'vertical' || direction === 'both') && scrollState.hasVertical;
  const showHorizontalBar = direction === 'both' && scrollState.hasHorizontal;

  return (
    <div className={`flex flex-col min-w-0 w-full ${className}`}>
      <div className="flex min-w-0 w-full items-stretch">
        <div
          ref={viewportRef}
          onScroll={updateScrollState}
          className={`flex-1 min-w-0 overflow-x-auto overflow-y-auto ${maxHeightClass}`}
        >
          {children}
        </div>

        {showVerticalRail && (
          <div className="shrink-0 w-7 bg-[#0E1219] border-l border-[#222834] flex flex-col items-center justify-between py-1 select-none">
            <button
              type="button"
              disabled={!scrollState.canUp}
              onPointerDown={() => startHold(0, -scrollStepPx)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  stepScroll(0, -scrollStepPx);
                }
              }}
              aria-label="Scroll up"
              title="Scroll up"
              className="w-5 h-6 flex items-center justify-center rounded bg-[#151B26] hover:bg-[#212A3A] border border-[#262D3B] text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>

            <div className="w-0.5 flex-1 my-1.5 bg-[#1C2230] rounded-full" aria-hidden="true" />

            <button
              type="button"
              disabled={!scrollState.canDown}
              onPointerDown={() => startHold(0, scrollStepPx)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  stepScroll(0, scrollStepPx);
                }
              }}
              aria-label="Scroll down"
              title="Scroll down"
              className="w-5 h-6 flex items-center justify-center rounded bg-[#151B26] hover:bg-[#212A3A] border border-[#262D3B] text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {showHorizontalBar && (
        <div className="shrink-0 h-7 bg-[#0E1219] border-t border-[#222834] flex items-center justify-between px-1 gap-2 select-none">
          <button
            type="button"
            disabled={!scrollState.canLeft}
            onPointerDown={() => startHold(-scrollStepPx, 0)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                stepScroll(-scrollStepPx, 0);
              }
            }}
            aria-label="Scroll left"
            title="Scroll left"
            className="w-6 h-5 flex items-center justify-center rounded bg-[#151B26] hover:bg-[#212A3A] border border-[#262D3B] text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="h-0.5 flex-1 bg-[#1C2230] rounded-full" aria-hidden="true" />

          <button
            type="button"
            disabled={!scrollState.canRight}
            onPointerDown={() => startHold(scrollStepPx, 0)}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                stepScroll(scrollStepPx, 0);
              }
            }}
            aria-label="Scroll right"
            title="Scroll right"
            className="w-6 h-5 flex items-center justify-center rounded bg-[#151B26] hover:bg-[#212A3A] border border-[#262D3B] text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
