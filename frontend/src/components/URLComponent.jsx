import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

const URL_REGEX = /(https?:\/\/(?:(?!https?:\/\/)[^\s])+|www\.[^\s]+)/g;
const URL_MATCH_REGEX = /^(https?:\/\/(?:(?!https?:\/\/)[^\s])+|www\.[^\s]+)$/;

export const formatLinksWithNewLines = (text) => {
    if (!text) return text;

    const parts = text.split(URL_REGEX);

    return parts
        .map((part, index) => {
            if (URL_MATCH_REGEX.test(part)) {
                let prevNonEmpty = "";
                for (let i = index - 1; i >= 0; i--) {
                    if (parts[i]) {
                        prevNonEmpty = parts[i];
                        break;
                    }
                }

                const needsNewLine = Boolean(prevNonEmpty) && !/\s$/.test(prevNonEmpty);
                return needsNewLine ? `\n${part}` : part;
            }
            return part;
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

    const parts = text.split(URL_REGEX);

    return (
        <>
            {parts.map((part, index) => {
                if (URL_MATCH_REGEX.test(part)) {
                    const href = toSafeHref(part);
                    if (!href) {
                        return part;
                    }

                    return (
                        <a key={index} href={href} target="_blank" rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            onMouseEnter={(e) => handleLinkMouseEnter(e, href, part)}
                            onMouseLeave={handleLinkMouseLeave}
                        >
                            {part}
                        </a>
                    );
                }
                return part;
            })}

            {hoveredLink && (
                createPortal(
                    <div
                        ref={previewRef}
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