import { useState, useEffect, useRef } from "react";
import { formatLinksWithNewLines } from "./URLComponent.jsx";
import CodeIcon from "./icons/CodeIcon.jsx";
import { outdentDescriptionText } from "../utils/descriptionCodeHelpers.js";

const MIRROR_STYLE_PROPS = [
    "boxSizing",
    "width",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "borderTopWidth",
    "borderRightWidth",
    "borderBottomWidth",
    "borderLeftWidth",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "textTransform",
    "wordSpacing",
    "tabSize",
];

const OPEN_TAG = "<code>";
const CLOSE_TAG = "</code>";

const findSurroundingOrContainedCodeBlock = (text, start, end) => {
    if (!text || typeof start !== "number" || typeof end !== "number" || start >= end) {
        return null;
    }

    const blockRegex = /<code>([\s\S]*?)<\/code>/gi;
    let match;
    while ((match = blockRegex.exec(text)) !== null) {
        const blockStart = match.index;
        const blockEnd = blockStart + match[0].length;
        const openTagLength = OPEN_TAG.length;
        const closeTagLength = CLOSE_TAG.length;
        const innerStart = blockStart + openTagLength;
        const innerEnd = blockEnd - closeTagLength;

        const isInsideBlock = start >= blockStart && end <= blockEnd;
        const coversBlock = start <= blockStart && end >= blockEnd;
        const touchesBlock = start < blockEnd && end > blockStart;

        if (isInsideBlock || coversBlock || touchesBlock) {
            return {
                blockStart,
                blockEnd,
                innerStart,
                innerEnd,
                innerText: match[1],
            };
        }
    }

    return null;
};

const selectionHasAnyCodeTag = (text, start, end) => {
    if (!text || typeof start !== "number" || typeof end !== "number" || start >= end) {
        return false;
    }
    const slice = text.slice(start, end);
    return /<\/?code>/i.test(slice) || Boolean(findSurroundingOrContainedCodeBlock(text, start, end));
};

function DescriptionEditComponent({
    name, value, textareaRef, onChangeText, onBlur, onResize,
    onScheduleSave, placeholder = "Enter description", size }) {

    const [selectionRange, setSelectionRange] = useState(null);
    const [buttonPos, setButtonPos] = useState({ top: -32, left: 0 });
    const wrapperRef = useRef(null);
    const anchorOffsetRef = useRef(null);

    useEffect(() => {
        setSelectionRange(null);
        anchorOffsetRef.current = null;
    }, [name]);

    const computeButtonPosition = (textarea, startIndex, endIndex) => {
        const wrapper = wrapperRef.current;
        if (!textarea || !wrapper) {
            return { top: 0, left: 0 };
        }

        const computed = window.getComputedStyle(textarea);
        const mirror = document.createElement("div");

        mirror.style.position = "fixed";
        mirror.style.top = "-9999px";
        mirror.style.left = "-9999px";
        mirror.style.visibility = "hidden";
        mirror.style.pointerEvents = "none";
        mirror.style.whiteSpace = "pre-wrap";
        mirror.style.wordBreak = computed.wordBreak || "break-word";
        mirror.style.overflowWrap = computed.overflowWrap || "break-word";

        for (const prop of MIRROR_STYLE_PROPS) {
            mirror.style[prop] = computed[prop];
        }

        const textContent = textarea.value || "";
        const clampedStart = Math.max(0, Math.min(startIndex, textContent.length));
        const clampedEnd = Math.max(clampedStart, Math.min(endIndex, textContent.length));

        const beforeNode = document.createTextNode(textContent.slice(0, clampedStart));
        const selectedNode = document.createTextNode(textContent.slice(clampedStart, clampedEnd));
        const selectedSpan = document.createElement("span");
        selectedSpan.appendChild(selectedNode);

        mirror.appendChild(beforeNode);
        mirror.appendChild(selectedSpan);
        document.body.appendChild(mirror);

        const mirrorRect = mirror.getBoundingClientRect();
        const wrapperRect = wrapper.getBoundingClientRect();
        const textareaRect = textarea.getBoundingClientRect();

        const range = document.createRange();
        range.selectNodeContents(selectedSpan);
        const clientRects = Array.from(range.getClientRects()).filter(
            (r) => r.width > 0 && r.height > 0
        );

        document.body.removeChild(mirror);

        const toWrapperCoords = (rect) => ({
            left: (textareaRect.left - wrapperRect.left) + (rect.left - mirrorRect.left) - textarea.scrollLeft,
            right: (textareaRect.left - wrapperRect.left) + (rect.right - mirrorRect.left) - textarea.scrollLeft,
            top: (textareaRect.top - wrapperRect.top) + (rect.top - mirrorRect.top) - textarea.scrollTop,
            bottom: (textareaRect.top - wrapperRect.top) + (rect.bottom - mirrorRect.top) - textarea.scrollTop,
        });

        const selectionBoxes = clientRects.length > 0
            ? clientRects.map(toWrapperCoords)
            : [toWrapperCoords(selectedSpan.getBoundingClientRect())];

        const firstBox = selectionBoxes[0];
        const lastBox = selectionBoxes[selectionBoxes.length - 1];

        const btnWidth = 32;
        const btnHeight = 32;
        const gap = 6;
        const maxLeft = Math.max(0, wrapper.clientWidth - btnWidth - 4);
        const maxTop = Math.max(0, wrapper.clientHeight - btnHeight - 4);

        const clampBox = (left, top) => ({
            left: Math.min(Math.max(0, left), maxLeft),
            top: Math.min(Math.max(0, top), maxTop),
        });

        const overlapsAnySelection = (box) => {
            const bRight = box.left + btnWidth;
            const bBottom = box.top + btnHeight;
            return selectionBoxes.some(
                (sel) =>
                    box.left < sel.right &&
                    bRight > sel.left &&
                    box.top < sel.bottom &&
                    bBottom > sel.top
            );
        };

        const candidates = [
            clampBox(firstBox.left, firstBox.top - btnHeight - gap),
            clampBox(lastBox.left, lastBox.bottom + gap),
            clampBox(lastBox.right + gap, lastBox.top),
            clampBox(firstBox.left - btnWidth - gap, firstBox.top),
            clampBox(firstBox.right + gap, firstBox.top),
        ];

        for (const candidate of candidates) {
            if (!overlapsAnySelection(candidate)) {
                return candidate;
            }
        }

        // Fallback: pick candidate with smallest overlap area
        let best = candidates[0];
        let smallestOverlap = Infinity;

        for (const candidate of candidates) {
            const bRight = candidate.left + btnWidth;
            const bBottom = candidate.top + btnHeight;
            const overlapArea = selectionBoxes.reduce((sum, sel) => {
                const xOverlap = Math.max(0, Math.min(bRight, sel.right) - Math.max(candidate.left, sel.left));
                const yOverlap = Math.max(0, Math.min(bBottom, sel.bottom) - Math.max(candidate.top, sel.top));
                return sum + xOverlap * yOverlap;
            }, 0);

            if (overlapArea < smallestOverlap) {
                smallestOverlap = overlapArea;
                best = candidate;
            }
        }

        return best;
    };

    const handleMouseDown = () => {
        const textarea = textareaRef.current;
        if (textarea && typeof textarea.selectionStart === "number") {
            anchorOffsetRef.current = textarea.selectionStart;
        }
    };

    const updateDescriptionSelection = () => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const { selectionStart, selectionEnd } = textarea;

        if (
            typeof selectionStart === "number" &&
            typeof selectionEnd === "number" &&
            selectionStart !== selectionEnd
        ) {
            setSelectionRange({ start: selectionStart, end: selectionEnd });
            setButtonPos(computeButtonPosition(textarea, selectionStart, selectionEnd));
        } else {
            setSelectionRange(null);
        }
    };

    const applyDescriptionUpdate = (nextText, nextStart, nextEnd) => {
        const textarea = textareaRef.current;

        onChangeText(nextText);
        setSelectionRange(null);
        anchorOffsetRef.current = null;
        onResize();

        if (textarea) {
            requestAnimationFrame(() => {
                textarea.focus({ preventScroll: true });
                textarea.setSelectionRange(nextStart, nextEnd);
            });
        }

        const formattedValue = formatLinksWithNewLines(nextText);
        onScheduleSave(formattedValue);
    };

    const handleToggleCodeOnSelection = () => {
        if (!selectionRange) return;

        const currentText = value || "";
        const start = Math.min(selectionRange.start, selectionRange.end);
        const end = Math.max(selectionRange.start, selectionRange.end);

        if (start < 0 || end > currentText.length || start >= end) {
            setSelectionRange(null);
            return;
        }

        const block = findSurroundingOrContainedCodeBlock(currentText, start, end);

        if (block) {
            const cleanedInner = block.innerText.replace(/<\/?code>/gi, "");
            const nextDescription =
                currentText.slice(0, block.blockStart) +
                cleanedInner +
                currentText.slice(block.blockEnd);

            const nextStart = block.blockStart;
            const nextEnd = block.blockStart + cleanedInner.length;
            applyDescriptionUpdate(nextDescription, nextStart, nextEnd);
            return;
        }

        const selectedText = currentText.slice(start, end);
        if (/<\/?code>/i.test(selectedText)) {
            const strippedText = selectedText.replace(/<\/?code>/gi, "");
            const nextDescription =
                currentText.slice(0, start) +
                strippedText +
                currentText.slice(end);
            applyDescriptionUpdate(nextDescription, start, start + strippedText.length);
            return;
        }

        const wrappedSnippet = `${OPEN_TAG}${selectedText}${CLOSE_TAG}`;
        const nextDescription =
            currentText.slice(0, start) +
            wrappedSnippet +
            currentText.slice(end);

        const nextCursorPos = start + wrappedSnippet.length;
        applyDescriptionUpdate(nextDescription, nextCursorPos, nextCursorPos);
    };

    const handleKeyDown = (e) => {
        if (e.key !== "Tab") return;

        const textarea = textareaRef.current;
        if (!textarea) return;

        const { selectionStart, selectionEnd } = textarea;
        if (typeof selectionStart !== "number" || typeof selectionEnd !== "number") return;

        e.preventDefault();
        e.stopPropagation();

        const currentText = value || "";

        if (e.shiftKey) {
            const { nextText, nextStart, nextEnd, changed } = outdentDescriptionText(
                currentText,
                selectionStart,
                selectionEnd
            );
            if (!changed) return;

            applyDescriptionUpdate(nextText, nextStart, nextEnd);
        }
    };

    const handleFieldBlur = (e) => {
        setSelectionRange(null);
        anchorOffsetRef.current = null;
        onBlur(e);
    };

    const hasCodeInSelection = selectionRange
        ? selectionHasAnyCodeTag(
            value || "",
            Math.min(selectionRange.start, selectionRange.end),
            Math.max(selectionRange.start, selectionRange.end)
        )
        : false;

    return (
        <div ref={wrapperRef} className="description-editor-wrapper">
            {selectionRange && (
                <button
                    type="button"
                    className={`code-selection-btn${hasCodeInSelection ? " is-code-active" : ""}`}
                    title={hasCodeInSelection ? "Remove code formatting" : "Wrap in code"}
                    style={{
                        position: "absolute",
                        top: `${buttonPos.top}px`,
                        left: `${buttonPos.left}px`,
                        zIndex: 10,
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleToggleCodeOnSelection}
                >
                    <CodeIcon size={size} />
                </button>
            )}
            <textarea
                ref={textareaRef}
                name={name}
                placeholder={placeholder}
                onMouseDown={handleMouseDown}
                onBlur={handleFieldBlur}
                onKeyDown={handleKeyDown}
                onSelect={updateDescriptionSelection}
                onMouseUp={updateDescriptionSelection}
                onKeyUp={updateDescriptionSelection}
                value={value || ""}
                onChange={onChangeText}
            />
        </div>
    );
}

export default DescriptionEditComponent;