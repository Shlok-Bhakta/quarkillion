import { useEffect } from "react";

const KEYBOARD_SHARE = 0.78;

export function useVisibleViewport() {
  useEffect(() => {
    const view = window.visualViewport;
    const root = document.documentElement;
    let tallest = 0;
    let width = 0;
    const update = () => {
      const height = view?.height ?? innerHeight;
      if (innerWidth !== width) {
        width = innerWidth;
        tallest = 0;
      }
      tallest = Math.max(tallest, height);
      root.style.setProperty("--view-height", `${height}px`);
      root.style.setProperty("--view-top", `${view?.offsetTop ?? 0}px`);
      root.style.setProperty("--stage-height", `${tallest}px`);
      root.toggleAttribute("data-keyboard", height < tallest * KEYBOARD_SHARE);
    };
    update();
    view?.addEventListener("resize", update);
    view?.addEventListener("scroll", update);
    addEventListener("resize", update);
    return () => {
      view?.removeEventListener("resize", update);
      view?.removeEventListener("scroll", update);
      removeEventListener("resize", update);
      root.removeAttribute("data-keyboard");
    };
  }, []);
}

const pageScrolls = () => {
  const page = document.scrollingElement ?? document.documentElement;
  return page.scrollHeight > page.clientHeight + 1 && getComputedStyle(document.body).overflowY !== "hidden";
};

export function useLockedView() {
  useEffect(() => {
    const stop = (event: Event) => event.preventDefault();
    const move = (event: TouchEvent) => {
      if (event.touches.length > 1 || !pageScrolls()) event.preventDefault();
    };
    const gestures = ["gesturestart", "gesturechange", "gestureend"];
    for (const name of gestures) document.addEventListener(name, stop, { passive: false });
    document.addEventListener("touchmove", move, { passive: false });
    return () => {
      for (const name of gestures) document.removeEventListener(name, stop);
      document.removeEventListener("touchmove", move);
    };
  }, []);
}

export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    return;
  }
}
