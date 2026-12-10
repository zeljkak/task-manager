import { useState, useEffect, useRef, useLayoutEffect, Fragment } from "react";
import { createPortal } from "react-dom";

// HANDLES LINKS AND CODE

const URL_REGEX = /(https?:\/\/(?:(?!https?:\/\/)[^\s])+|www\.[^\s]+)/g;
const URL_MATCH_REGEX = /^(https?:\/\/(?:(?!https?:\/\/)[^\s])+|www\.[^\s]+)$/;

const normalizeCodeMarkup = (text) => {
    if (!text) return text;

    const allTags = [];
    const scanRegex = /<\/?code>/gi;
    let scanMatch;
    while ((scanMatch = scanRegex.exec(text)) !== null) {
        allTags.push({
            raw: scanMatch[0],
            isClosing: /^<\/code>$/i.test(scanMatch[0]),
            index: scanMatch.index,
            length: scanMatch[0].length,
        });
    }

    if (allTags.length === 0) return text;

    // pair each opening <code> with the last </code> before the next opening <code>
    const activeOpenTagIndex = new Set();
    const activeCloseTagIndex = new Set();

    let i = 0;
    while (i < allTags.length) {
        if (allTags[i].isClosing) {
            i += 1;
            continue;
        }

        let nextOpenIndex = allTags.length;
        for (let j = i + 1; j < allTags.length; j++) {
            if (!allTags[j].isClosing) {
                nextOpenIndex = j;
                break;
            }
        }

        let chosenCloseIndex = -1;
        for (let k = nextOpenIndex - 1; k > i; k--) {
            if (allTags[k].isClosing) {
                chosenCloseIndex = k;
                break;
            }
        }

        if (chosenCloseIndex !== -1) {
            activeOpenTagIndex.add(i);
            activeCloseTagIndex.add(chosenCloseIndex);
            i = chosenCloseIndex + 1;
        } else {
            // drop unclosed opening <code> so it doesn't leave dangling markup
            i += 1;
        }
    }

    let output = "";
    let lastIndex = 0;

    for (let idx = 0; idx < allTags.length; idx++) {
        const tag = allTags[idx];
        output += text.slice(lastIndex, tag.index);

        if (activeOpenTagIndex.has(idx)) {
            output += "<code>";
        } else if (activeCloseTagIndex.has(idx)) {
            output += "</code>";
        }
        // all other <code> or </code> tags (nested, middle, or stray) are omitted

        lastIndex = tag.index + tag.length;
    }

    output += text.slice(lastIndex);
    return output;
};

const CODE_SPLIT_REGEX = /(<code>[\s\S]*?<\/code>)/gi;
const CODE_BLOCK_REGEX = /^<code>([\s\S]*?)<\/code>$/i;

export const formatLinksWithNewLines = (text) => {
    if (!text) return text;

    const normalized = normalizeCodeMarkup(text);
    const segments = normalized.split(CODE_SPLIT_REGEX);

    return segments
        .map((segment, segIndex) => {
            if (CODE_BLOCK_REGEX.test(segment)) {
                return segment;
            }

            const parts = segment.split(URL_REGEX);
            return parts
                .map((part, partIndex) => {
                    if (URL_MATCH_REGEX.test(part)) {
                        let prevNonEmpty = "";
                        for (let i = partIndex - 1; i >= 0; i--) {
                            if (parts[i]) {
                                prevNonEmpty = parts[i];
                                break;
                            }
                        }

                        if (!prevNonEmpty && segIndex > 0) {
                            for (let s = segIndex - 1; s >= 0; s--) {
                                if (segments[s]) {
                                    prevNonEmpty = segments[s];
                                    break;
                                }
                            }
                        }

                        const needsNewLine =
                            Boolean(prevNonEmpty) &&
                            !/[\s>]$/.test(prevNonEmpty);
                        return needsNewLine ? `\n${part}` : part;
                    }
                    return part;
                })
                .join("");
        })
        .join("");
};

const toSafeHref = (rawPart) => {
    const candidate = /^https?:\/\//i.test(rawPart) ? rawPart : `https://${rawPart}`;
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return parsed.toString();
        }
        return null;
    } catch {
        return null;
    }
};

const getHostname = (url) => {
    try {
        return new URL(url).hostname;
    } catch {
        return url;
    }
};

function URLComponent({ text, placeholder = "Enter description" }) {
    const [hoveredLink, setHoveredLink] = useState(null);
    const previewRef = useRef(null);

    useEffect(() => {
        const clearHover = () => setHoveredLink(null);
        window.addEventListener("scroll", clearHover, true);
        return () => window.removeEventListener("scroll", clearHover, true);
    }, []);

    useLayoutEffect(() => {
        if (!hoveredLink || !previewRef.current) return;

        const { width: actualWidth, height: actualHeight } =
            previewRef.current.getBoundingClientRect();
        const margin = 8;

        const clampedLeft = Math.min(
            Math.max(margin, hoveredLink.left),
            window.innerWidth - actualWidth - margin
        );

        let nextTop = hoveredLink.top;
        if (nextTop + actualHeight > window.innerHeight - margin) {
            const aboveTop = hoveredLink.anchorTop - actualHeight - 6;
            nextTop = aboveTop >= margin
                ? aboveTop
                : Math.max(margin, window.innerHeight - actualHeight - margin);
        }

        if (
            Math.abs(clampedLeft - hoveredLink.left) > 1 ||
            Math.abs(nextTop - hoveredLink.top) > 1
        ) {
            setHoveredLink((prev) =>
                prev ? { ...prev, left: clampedLeft, top: nextTop } : prev
            );
        }
    }, [hoveredLink?.href, hoveredLink?.top, hoveredLink?.left, hoveredLink?.anchorTop]);

    if (!text) {
        return <span className="placeholder-text">{placeholder}</span>;
    }

    const handleLinkMouseEnter = (e, href, label) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const previewWidth = 320;
        const clampedLeft = Math.min(
            Math.max(8, rect.left),
            window.innerWidth - previewWidth - 8
        );

        setHoveredLink({
            href,
            label,
            anchorTop: rect.top,
            top: rect.bottom + 6,
            left: clampedLeft,
        });
    };

    const handleLinkMouseLeave = () => {
        setHoveredLink(null);
    };

    const renderPlainOrLinkSegment = (segment, keyPrefix) => {
        const parts = segment.split(URL_REGEX);

        return parts.map((part, index) => {
            if (URL_MATCH_REGEX.test(part)) {
                const href = toSafeHref(part);
                if (!href) {
                    return <Fragment key={`${keyPrefix}-${index}`}>{part}</Fragment>;
                }

                return (
                    <a key={`${keyPrefix}-${index}`}
                        href={href} target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        onMouseEnter={(e) => handleLinkMouseEnter(e, href, part)}
                        onMouseLeave={handleLinkMouseLeave}
                    >
                        {part}
                    </a>
                );
            }
            return <Fragment key={`${keyPrefix}-${index}`}>{part}</Fragment>;
        });
    };

    const normalizedText = normalizeCodeMarkup(text);
    const segments = normalizedText.split(CODE_SPLIT_REGEX);

    return (
        <>
            {segments.map((segment, index) => {
                const codeMatch = segment.match(CODE_BLOCK_REGEX);
                if (codeMatch) {
                    const innerCode = codeMatch[1].replace(/<\/?code>/gi, "");
                    return <code key={`code-${index}`}>{innerCode}</code>;
                }
                return renderPlainOrLinkSegment(segment, `seg-${index}`);
            })}

            {hoveredLink && (
                createPortal(
                    <div ref={previewRef}
                        className={"link-hover-preview"}
                        style={{
                            position: "fixed",
                            top: `${hoveredLink.top}px`,
                            left: `${hoveredLink.left}px`,
                            zIndex: 1000,
                        }}
                    >
                        <div className="link-hover-domain">
                            <strong>{getHostname(hoveredLink.href)}</strong>
                        </div>
                        <div className="link-hover-url">{hoveredLink.href}</div>
                        <div className="link-hover-hint">Click to open in new tab</div>
                    </div>,
                    document.body
                )
            )}
        </>
    );
}

export default URLComponent;