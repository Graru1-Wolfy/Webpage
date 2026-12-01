import { describe, expect, it } from "vitest";
import { nextBetterChoice, suggestedMinTierFromRank, titleFromRank } from "./rankTitles";

describe("titleFromRank (Plaza ladder)", () => {
  it("maps Graru1-like ranks to Plebeian V, not I", () => {
    expect(titleFromRank(1156).title).toBe("Plebeian V");
    expect(titleFromRank(1017).title).toBe("Plebeian V");
    expect(titleFromRank(1256).title).toBe("Plebeian V");
  });

  it("does not collapse the whole Plebeian band to I", () => {
    expect(titleFromRank(1300).title).toBe("Plebeian V");
    expect(titleFromRank(1600).title).toBe("Plebeian IV");
    expect(titleFromRank(1900).title).toBe("Plebeian III");
    expect(titleFromRank(2200).title).toBe("Plebeian II");
    expect(titleFromRank(2500).title).toBe("Plebeian I");
  });

  it("handles top and unranked", () => {
    expect(titleFromRank(1).title).toBe("Emperor");
    expect(titleFromRank(null).title).toBe("Unranked");
  });

  it("suggests tier 4+ for Plebeian ranks", () => {
    expect(suggestedMinTierFromRank(1156)).toBe(4);
    expect(suggestedMinTierFromRank(1017)).toBe(4);
  });

  it("steps Plebeian IV toward Plebeian V", () => {
    expect(nextBetterChoice(1600)?.label).toBe("Plebeian V");
    expect(nextBetterChoice(1156)?.label).toBe("Jester I");
  });
});
