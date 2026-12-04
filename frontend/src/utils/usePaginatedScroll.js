import { useEffect, useRef, useCallback } from "react";

export function usePaginatedScroll({
  fetchSinglePage,
  page,
  hasMore,
  threshold = 150,
}) {
  const pageRef = useRef(page);
  const hasMoreRef = useRef(hasMore);
  const fetchingRef = useRef(false);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  const loadPagesUpTo = useCallback(async (targetMaxPage) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    try {
      const firstResult = await fetchSinglePage(1, {
        isNewFilter: true,
        recordMaxPage: true,
      });
      let canContinue = firstResult.more;

      for (let p = 2; p <= targetMaxPage && canContinue; p++) {
        const nextResult = await fetchSinglePage(p, {
          isNewFilter: false,
          recordMaxPage: true,
        });
        canContinue = nextResult.more;
      }
    } finally {
      fetchingRef.current = false;
    }
  }, [fetchSinglePage]);

  const fetchNextPage = useCallback(async () => {
    if (fetchingRef.current || !hasMoreRef.current) return;
    fetchingRef.current = true;

    try {
      const nextPage = pageRef.current + 1;
      await fetchSinglePage(nextPage, {
        isNewFilter: false,
        recordMaxPage: true,
      });
    } finally {
      fetchingRef.current = false;
    }
  }, [fetchSinglePage]);

  const fetchNextPageRef = useRef(fetchNextPage);
  useEffect(() => {
    fetchNextPageRef.current = fetchNextPage;
  }, [fetchNextPage]);

  useEffect(() => {
    const scrollContainer = document.getElementById("content") || window;

    const handleVerticalScroll = () => {
      const target =
        scrollContainer === window
          ? document.documentElement
          : scrollContainer;

      const { scrollTop, scrollHeight, clientHeight } = target;
      const isBottom = scrollHeight - scrollTop - clientHeight <= threshold;

      if (isBottom && hasMoreRef.current && !fetchingRef.current) {
        fetchNextPageRef.current();
      }
    };

    scrollContainer.addEventListener("scroll", handleVerticalScroll);
    return () => scrollContainer.removeEventListener("scroll", handleVerticalScroll);
  }, [threshold]);

  return {
    pageRef,
    hasMoreRef,
    fetchingRef,
    loadPagesUpTo,
    fetchNextPage,
  };
}