import { beforeEach, describe, expect, it } from "vitest";

import { viewStateFixture } from "./fixtures";
import { setupHtml } from "./setup";

/**
 * The tab scrolls inside #view rather than scrolling the page, which is what
 * keeps the top bar pinned. These assertions guard that structure: the CSS that
 * implements it only works if the elements stay in these relationships.
 */
describe("tab layout", () => {
  beforeEach(() => {
    setupHtml(viewStateFixture());
  });

  it("keeps the docked panels outside the scrolling region", () => {
    const view = document.getElementById("view")!;

    // #view is inset by these panels, so they cannot scroll with it.
    for (const id of ["filesPanel", "fullDiffPanel"]) {
      const panel = document.getElementById(id)!;
      expect(panel).not.toBeNull();
      expect(view.contains(panel)).toBe(false);
    }
  });
});
