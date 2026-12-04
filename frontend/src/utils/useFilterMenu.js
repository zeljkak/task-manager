import { useState, useEffect, useCallback } from "react";

export function useFilterMenu() {
  const [isMainOpen, setIsMainOpen] = useState(false);
  const [activeSubMenu, setActiveSubMenu] = useState(null);

  useEffect(() => {
    function handleClickOutside(event) {
      const clickedInsideMenu = event.target.closest(".filter-options");
      const clickedFilterButton = event.target.closest(".filter-button");

      if (!clickedInsideMenu && !clickedFilterButton) {
        setIsMainOpen(false);
        setActiveSubMenu(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleMainFilter = useCallback(() => {
    setIsMainOpen((prev) => {
      const nextOpen = !prev;
      if (!nextOpen) {
        setActiveSubMenu(null);
      }
      return nextOpen;
    });
  }, []);

  const toggleSubMenu = useCallback((menuName) => {
    setActiveSubMenu((prev) => (prev === menuName ? null : menuName));
  }, []);

  const closeSubMenu = useCallback(() => {
    setActiveSubMenu(null);
  }, []);

  return {
    isMainOpen,
    activeSubMenu,
    toggleMainFilter,
    toggleSubMenu,
    closeSubMenu,
  };
}