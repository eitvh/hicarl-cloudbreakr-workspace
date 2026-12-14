"use client";

import {useEffect} from "react";

export function ThemeIcon() {
  useEffect(() => {
    // Next can insert route metadata after hydration.
    function sync() {
      const logo = document.documentElement.classList.contains("dark") ? "/brand/hicarl-inverse.svg" : "/brand/hicarl.svg";
      document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach(icon => {
        if (icon.getAttribute("href") === logo) return;
        icon.type = "image/svg+xml";
        icon.sizes.value = "any";
        icon.href = logo;
      });
    }
    const observer = new MutationObserver(sync);
    observer.observe(document.head, {childList: true});
    observer.observe(document.documentElement, {attributeFilter: ["class"]});
    sync();
    return () => observer.disconnect();
  }, []);
  return null;
}
