export interface TextSegmentInput {
    text: string;
    /** Optional identifier of the enclosing block element to insert virtual whitespace at block boundaries. */
    blockId?: number;
    /** Optional 1-based source line of the enclosing block element. */
    sourceLine?: number | null;
}

export interface TextHighlightSlice {
    segmentIndex: number;
    startOffset: number;
    endOffset: number;
}

export interface TextMatchOptions {
    selectedText: string;
    contextBefore?: string;
    contextAfter?: string;
    sourceLine?: number | null;
}

interface CharMapEntry {
    segmentIndex: number;
    offset: number;
}

function normalizeWhitespace(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}

/**
 * Locates a text comment across one or more text segments (e.g. DOM Text nodes
 * spanning inline formatting or multiple blocks), tolerating whitespace normalization
 * and disambiguating repeated phrases using surrounding context and source line.
 */
export function findHighlightSlices(
    segments: TextSegmentInput[],
    options: TextMatchOptions
): TextHighlightSlice[] {
    const needle = normalizeWhitespace(options.selectedText);
    if (!needle) {
        return [];
    }

    const chars: string[] = [];
    const map: Array<CharMapEntry | null> = [];
    let lastWasSpace = true;
    let prevBlockId: number | undefined = undefined;

    for (let segIdx = 0; segIdx < segments.length; segIdx++) {
        const seg = segments[segIdx];
        if (
            prevBlockId !== undefined &&
            seg.blockId !== undefined &&
            seg.blockId !== prevBlockId &&
            !lastWasSpace
        ) {
            chars.push(' ');
            map.push(null);
            lastWasSpace = true;
        }
        if (seg.blockId !== undefined) {
            prevBlockId = seg.blockId;
        }

        const text = seg.text;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (/\s/.test(ch)) {
                if (!lastWasSpace) {
                    chars.push(' ');
                    map.push({ segmentIndex: segIdx, offset: i });
                    lastWasSpace = true;
                }
            } else {
                chars.push(ch);
                map.push({ segmentIndex: segIdx, offset: i });
                lastWasSpace = false;
            }
        }
    }

    const flatText = chars.join('');
    const candidates: number[] = [];
    let searchFrom = 0;
    while (searchFrom <= flatText.length - needle.length) {
        const idx = flatText.indexOf(needle, searchFrom);
        if (idx === -1) {
            break;
        }
        candidates.push(idx);
        searchFrom = idx + 1;
    }

    if (candidates.length === 0) {
        return [];
    }

    const normBefore = normalizeWhitespace(options.contextBefore ?? '');
    const normAfter = normalizeWhitespace(options.contextAfter ?? '');

    let bestStart = candidates[0];
    let bestScore = -Infinity;

    for (const startIdx of candidates) {
        let score = 0;
        if (normBefore) {
            const prefix = flatText.slice(Math.max(0, startIdx - normBefore.length - 4), startIdx).trim();
            if (prefix.endsWith(normBefore)) {
                score += 10;
            }
        }
        if (normAfter) {
            const endIdx = startIdx + needle.length;
            const suffix = flatText.slice(endIdx, endIdx + normAfter.length + 4).trim();
            if (suffix.startsWith(normAfter)) {
                score += 10;
            }
        }
        if (options.sourceLine !== null && options.sourceLine !== undefined) {
            const entry = map[startIdx];
            const segLine = entry ? segments[entry.segmentIndex].sourceLine : null;
            if (segLine !== null && segLine !== undefined) {
                const dist = Math.abs(segLine - options.sourceLine);
                if (dist === 0) {
                    score += 6;
                } else if (dist <= 3) {
                    score += 3;
                }
            }
        }
        if (score > bestScore) {
            bestScore = score;
            bestStart = startIdx;
        }
    }

    // Group mapped characters in [bestStart, bestStart + needle.length) by segmentIndex
    const bySegment = new Map<number, { startOffset: number; endOffset: number }>();
    const bestEnd = bestStart + needle.length;
    for (let i = bestStart; i < bestEnd; i++) {
        const entry = map[i];
        if (!entry) {
            continue;
        }
        const existing = bySegment.get(entry.segmentIndex);
        if (!existing) {
            bySegment.set(entry.segmentIndex, {
                startOffset: entry.offset,
                endOffset: entry.offset + 1,
            });
        } else {
            existing.endOffset = Math.max(existing.endOffset, entry.offset + 1);
        }
    }

    return Array.from(bySegment.entries())
        .sort(([a], [b]) => a - b)
        .map(([segmentIndex, range]) => ({
            segmentIndex,
            startOffset: range.startOffset,
            endOffset: range.endOffset,
        }));
}
