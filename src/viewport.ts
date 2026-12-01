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

export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    return;
  }
}
