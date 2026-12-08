import { describe, expect, it } from "vitest";

import { changeBadge } from "@/extension/graphViews";

describe("changeBadge", () => {
  it("counts every changed file", () => {
    expect(changeBadge({ modified: 2, deleted: 1 })?.value).toBe(3);
  });

  it("shows nothing for a clean working tree", () => {
    expect(changeBadge({ modified: 0, deleted: 0 })).toBeUndefined();
  });
});
