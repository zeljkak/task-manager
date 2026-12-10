import { useState, useRef, useEffect, useCallback } from "react";

function getScrollContainer() {
  return document.getElementById("content") || document.scrollingElement || document.documentElement;
}

function mapRenderedOffsetToRawOffset(rawText, renderedOffset) {
  if (!rawText) return 0;
  if (renderedOffset <= 0) return 0;

  let renderedCount = 0;
  let rawIndex = 0;
  const tagRegex = /<\/?code>/gi;

  while (rawIndex < rawText.length) {
    tagRegex.lastIndex = rawIndex;
    const tagMatch = tagRegex.exec(rawText);

    // if the next thing is a <code> or </code> tag, jump over the tag
    // without counting it toward rendered characters
    if (tagMatch && tagMatch.index === rawIndex) {
      rawIndex += tagMatch[0].length;
      continue;
    }

    const nextStop = tagMatch ? tagMatch.index : rawText.length;
    const chunkLen = nextStop - rawIndex;

    if (renderedCount + chunkLen >= renderedOffset) {
      return rawIndex + (renderedOffset - renderedCount);
    }

    renderedCount += chunkLen;
    rawIndex = nextStop;
  }

  return rawText.length;
}

export function adjustDescriptionHeight(textareaEl) {
  if (!textareaEl) return;
  const scrollEl = getScrollContainer();
  const prevScrollTop = scrollEl ? scrollEl.scrollTop : null;

  textareaEl.style.height = "auto";
  textareaEl.style.height = `${textareaEl.scrollHeight}px`;

  if (scrollEl && prevScrollTop !== null) {
    scrollEl.scrollTop = prevScrollTop;
  }
}

export function getCaretOffsetFromPoint(containerEl, clientX, clientY, fallbackText = "") {
  if (!containerEl) return fallbackText.length;

  let targetNode = null;
  let targetOffset = 0;

  if (typeof document.caretPositionFromPoint === "function") {
    const pos = document.caretPositionFromPoint(clientX, clientY);
    if (pos && containerEl.contains(pos.offsetNode)) {
      targetNode = pos.offsetNode;
      targetOffset = pos.offset;
    }
  }

  if (!targetNode) {
    return fallbackText.length;
  }

  const prefixRange = document.createRange();
  prefixRange.selectNodeContents(containerEl);
  prefixRange.setEnd(targetNode, targetOffset);
  return prefixRange.toString().length;
}

export function useEditableDescription(descriptionValue) {
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const descriptionTextareaRef = useRef(null);
  const descriptionPreviewRef = useRef(null);
  const pendingCursorPosRef = useRef(null);
  const savedScrollTopRef = useRef(null);

  useEffect(() => {
    if (isEditingDescription && descriptionTextareaRef.current) {
      const textarea = descriptionTextareaRef.current;
      const scrollEl = getScrollContainer();
      const targetScrollTop =
        typeof savedScrollTopRef.current === "number"
          ? savedScrollTopRef.current
          : scrollEl
          ? scrollEl.scrollTop
          : null;

      textarea.focus({ preventScroll: true });

      const targetPos =
        typeof pendingCursorPosRef.current === "number"
          ? Math.min(Math.max(0, pendingCursorPosRef.current), textarea.value.length)
          : textarea.value.length;

      textarea.setSelectionRange(targetPos, targetPos);
      pendingCursorPosRef.current = null;
      adjustDescriptionHeight(textarea);

      if (scrollEl && typeof targetScrollTop === "number") {
        scrollEl.scrollTop = targetScrollTop;
      }

      requestAnimationFrame(() => {
        if (scrollEl && typeof targetScrollTop === "number") {
          scrollEl.scrollTop = targetScrollTop;
        }
        savedScrollTopRef.current = null;
      });
    }
  }, [isEditingDescription]);

  const handleDescriptionPreviewClick = useCallback((e) => {
    if (e.target.closest("a")) {
      return;
    }

    const scrollEl = getScrollContainer();
    if (scrollEl) {
      savedScrollTopRef.current = scrollEl.scrollTop;
    }

    const currentText = descriptionValue || "";
    const renderedOffset = getCaretOffsetFromPoint(
      descriptionPreviewRef.current,
      e.clientX,
      e.clientY,
      currentText
    );
    pendingCursorPosRef.current = mapRenderedOffsetToRawOffset(currentText, renderedOffset);
    setIsEditingDescription(true);
  }, [descriptionValue]);

  const resizeDescription = useCallback(() => {
    if (descriptionTextareaRef.current) {
      requestAnimationFrame(() => {
        adjustDescriptionHeight(descriptionTextareaRef.current);
      });
    }
  }, []);

  const resizeDescriptionPreservingScroll = useCallback(() => {
    const scrollEl = getScrollContainer();
    const prevScrollTop = scrollEl ? scrollEl.scrollTop : null;

    resizeDescription();

    requestAnimationFrame(() => {
      if (scrollEl && prevScrollTop !== null) {
        scrollEl.scrollTop = prevScrollTop;
      }
    });
  }, [resizeDescription]);

  return {
    isEditingDescription,
    setIsEditingDescription,
    descriptionTextareaRef,
    descriptionPreviewRef,
    handleDescriptionPreviewClick,
    resizeDescription,
    resizeDescriptionPreservingScroll,
  };
}