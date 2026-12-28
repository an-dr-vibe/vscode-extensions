export interface HistoryEntry {
    relativePath: string;
    anchor?: string;
}

/**
 * Browser-style back/forward navigation history for documentation pages.
 */
export class NavigationHistory {
    private entries: HistoryEntry[] = [];
    private currentIndex = -1;

    get current(): HistoryEntry | null {
        if (this.currentIndex < 0 || this.currentIndex >= this.entries.length) {
            return null;
        }
        return this.entries[this.currentIndex];
    }

    canGoBack(): boolean {
        return this.currentIndex > 0;
    }

    canGoForward(): boolean {
        return this.currentIndex >= 0 && this.currentIndex < this.entries.length - 1;
    }

    push(entry: HistoryEntry): void {
        const current = this.current;
        if (
            current &&
            current.relativePath.toLowerCase() === entry.relativePath.toLowerCase() &&
            (current.anchor ?? '') === (entry.anchor ?? '')
        ) {
            return;
        }

        if (this.currentIndex < this.entries.length - 1) {
            this.entries = this.entries.slice(0, this.currentIndex + 1);
        }
        this.entries.push({
            relativePath: entry.relativePath,
            anchor: entry.anchor,
        });
        this.currentIndex = this.entries.length - 1;
    }

    back(): HistoryEntry | null {
        if (!this.canGoBack()) {
            return null;
        }
        this.currentIndex--;
        return this.entries[this.currentIndex];
    }

    forward(): HistoryEntry | null {
        if (!this.canGoForward()) {
            return null;
        }
        this.currentIndex++;
        return this.entries[this.currentIndex];
    }

    /**
     * Drops entries whose files no longer exist, collapsing adjacent duplicates
     * and keeping the pointer on the closest valid entry.
     */
    prune(validLowerPaths: Set<string>): void {
        if (this.entries.length === 0) {
            return;
        }
        const nextEntries: HistoryEntry[] = [];
        let nextIndex = -1;

        for (let i = 0; i < this.entries.length; i++) {
            const item = this.entries[i];
            if (!validLowerPaths.has(item.relativePath.toLowerCase())) {
                continue;
            }
            const prev = nextEntries[nextEntries.length - 1];
            const isDup = prev &&
                prev.relativePath.toLowerCase() === item.relativePath.toLowerCase() &&
                (prev.anchor ?? '') === (item.anchor ?? '');
            if (!isDup) {
                nextEntries.push(item);
            }
            if (i <= this.currentIndex) {
                nextIndex = nextEntries.length - 1;
            }
        }

        this.entries = nextEntries;
        if (nextEntries.length === 0) {
            this.currentIndex = -1;
        } else if (nextIndex < 0) {
            this.currentIndex = 0;
        } else {
            this.currentIndex = Math.min(nextIndex, nextEntries.length - 1);
        }
    }
}
