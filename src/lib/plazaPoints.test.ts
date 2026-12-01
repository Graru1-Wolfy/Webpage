import { describe, expect, it } from "vitest";
import {
  calculatePlazaPoints,
  mapCompletionPoints,
  pickClassDifficulty,
  planMapsForNextRank,
} from "./tempusClient";
import { plazaPoints } from "./recommendLogic";

describe("Tempus tier_info shape", () => {
  it("reads numeric tier_info and rating_info", () => {
    expect(pickClassDifficulty({ "3": 4, "4": 7 }, { "3": 2, "4": 1 }, 3)).toEqual({
      tier: 4,
      rating: 2,
    });
    expect(pickClassDifficulty({ "3": 4, "4": 7 }, { "3": 2, "4": 1 }, 4)).toEqual({
      tier: 7,
      rating: 1,
    });
  });
});

describe("Plaza points", () => {
  it("completion-only tier 3 map", () => {
    expect(mapCompletionPoints(3)).toBe(5);
    expect(calculatePlazaPoints({ type: "map", tier: 3, placement: null })).toBe(5);
  });

  it("adds rating placement for #1 R1", () => {
    expect(calculatePlazaPoints({ type: "map", tier: 3, rating: 1, placement: 1 })).toBe(1005);
  });

  it("matches live course WR on jump_lathy_final C1 soldier T1 R1", () => {
    expect(plazaPoints(1, 1, 1, "course")).toBe(500.5);
  });

  it("course and bonus G5 are completion-only", () => {
    expect(plazaPoints(1, 4, 15, "course")).toBe(0.5);
    expect(plazaPoints(1, 4, 15, "bonus")).toBe(0.2);
    expect(plazaPoints(2, 4, 15, "map")).toBe(2.5);
  });

  it("plans maps until points covered", () => {
    const plan = planMapsForNextRank(
      [
        { name: "a", tier: 2, rating: 4, completed: false, estPoints: 2.5, estGain: 2.5 },
        { name: "b", tier: 3, rating: 4, completed: false, estPoints: 5, estGain: 5 },
        { name: "c", tier: 1, rating: 4, completed: true, estPoints: 1, estGain: 0 },
      ],
      6,
    );
    expect(plan.totalGain).toBeGreaterThanOrEqual(6);
    expect(plan.maps.every((m) => !m.completed)).toBe(true);
  });
});
