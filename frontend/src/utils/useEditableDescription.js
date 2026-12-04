import { useState, useRef, useEffect, useCallback } from "react";

export function adjustDescriptionHeight(textareaEl) {
  if (!textareaEl) return;
  textareaEl.style.height = "auto";
  textareaEl.style.height = `${textareaEl.scrollHeight}px`;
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

  useEffect(() => {
    if (isEditingDescription && descriptionTextareaRef.current) {
      const textarea = descriptionTextareaRef.current;
      textarea.focus();

      const targetPos =
        typeof pendingCursorPosRef.current === "number"
          ? Math.min(Math.max(0, pendingCursorPosRef.current), textarea.value.length)
          : textarea.value.length;

      textarea.setSelectionRange(targetPos, targetPos);
      pendingCursorPosRef.current = null;
      adjustDescriptionHeight(textarea);
    }
  }, [isEditingDescription]);

  const handleDescriptionPreviewClick = useCallback((e) => {
    if (e.target.closest("a")) {
      return;
    }

    const currentText = descriptionValue || "";
    pendingCursorPosRef.current = getCaretOffsetFromPoint(
      descriptionPreviewRef.current,
      e.clientX,
      e.clientY,
      currentText
    );
    setIsEditingDescription(true);
  }, [descriptionValue]);

  const resizeDescription = useCallback(() => {
    if (descriptionTextareaRef.current) {
      requestAnimationFrame(() => {
        adjustDescriptionHeight(descriptionTextareaRef.current);
      });
    }
  }, []);

  return {
    isEditingDescription,
    setIsEditingDescription,
    descriptionTextareaRef,
    descriptionPreviewRef,
    handleDescriptionPreviewClick,
    resizeDescription,
  };
}