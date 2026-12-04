import { useEffect } from "react";

export function scrollElementIntoViewCentered(element) {
  if (!element) return;
  requestAnimationFrame(() => {
    element.scrollIntoView({
      behavior: "smooth",
      block: "center",
      inline: "center",
    });
  });
}

export function useScrollErrorIntoView(error, ref) {
  useEffect(() => {
    if (error && ref.current) {
      scrollElementIntoViewCentered(ref.current);
    }
  }, [error, ref]);
}