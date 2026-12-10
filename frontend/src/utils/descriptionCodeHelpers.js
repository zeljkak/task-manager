const INDENT_WIDTH = 4;

export const hasCodeTagOverlap = (text, start, end) => {
    if (!text || typeof start !== "number" || typeof end !== "number" || start >= end) {
        return false;
    }

    const blockRegex = /<code>[\s\S]*?<\/code>/gi;
    let blockMatch;
    while ((blockMatch = blockRegex.exec(text)) !== null) {
        const blockStart = blockMatch.index;
        const blockEnd = blockStart + blockMatch[0].length;
        if (start < blockEnd && end > blockStart) {
            return true;
        }
    }

    const singleTagRegex = /<\/?code>/gi;
    let tagMatch;
    while ((tagMatch = singleTagRegex.exec(text)) !== null) {
        const tagStart = tagMatch.index;
        const tagEnd = tagStart + tagMatch[0].length;
        if (start < tagEnd && end > tagStart) {
            return true;
        }
    }

    return false;
};

export const outdentDescriptionText = (text, selectionStart, selectionEnd) => {
    const start = Math.min(selectionStart, selectionEnd);
    const end = Math.max(selectionStart, selectionEnd);

    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const nextNewline = text.indexOf("\n", end);
    const lineEnd = nextNewline === -1 ? text.length : nextNewline;

    const block = text.slice(lineStart, lineEnd);
    const lines = block.split("\n");

    let firstLineRemoved = 0;
    let totalRemoved = 0;

    const outdentedLines = lines.map((line, idx) => {
        let removed = 0;
        if (line.startsWith("\t")) {
            removed = 1;
        } else {
            const match = line.match(/^ {1,4}/);
            removed = match ? Math.min(match[0].length, INDENT_WIDTH) : 0;
        }

        totalRemoved += removed;
        if (idx === 0) {
            firstLineRemoved = removed;
        }

        return line.slice(removed);
    });

    const nextBlock = outdentedLines.join("\n");
    const nextText = text.slice(0, lineStart) + nextBlock + text.slice(lineEnd);

    const nextStart =
        start <= lineStart
            ? start
            : Math.max(lineStart, start - firstLineRemoved);
    const nextEnd = Math.max(nextStart, end - totalRemoved);

    return {
        nextText,
        nextStart,
        nextEnd,
        changed: nextText !== text,
    };
};