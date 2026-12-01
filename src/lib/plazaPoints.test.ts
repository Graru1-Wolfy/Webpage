import { describe, expect, it } from "vitest";
import {
  calculatePlazaPoints,
  mapCompletionPoints,
  pickClassDifficulty,
  planMapsForNextRank,
} from "./tempusClient";
import {
  finishBandLabel,
  groupPointGain,
  improveCutoffRank,
  nextGroupStep,
  plazaPoints,
} from "./recommendLogic";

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

describe("Improve steps beyond G2", () => {
  it("labels TT with placement and climbs G1→TT→#n→WR", () => {
    expect(finishBandLabel(7)).toBe("TT · #7");
    expect(finishBandLabel(11)).toBe("G1");
    expect(nextGroupStep(11)).toEqual({ placement: 10, group: "TT", label: "TT" });
    expect(nextGroupStep(7)).toEqual({ placement: 6, group: "TT", label: "#6" });
    expect(nextGroupStep(2)).toEqual({ placement: 1, group: "WR", label: "WR" });
    expect(nextGroupStep(1)).toBeNull();
  });

  it("uses placement ranks for TT/WR cutoffs and g-fields for G bands", () => {
    const info = { name: "jump_x", id: 1, soldier_g1: 42, soldier_g4: 200 };
    expect(improveCutoffRank(info, "soldier", nextGroupStep(12))).toBe(42);
    expect(improveCutoffRank(info, "soldier", nextGroupStep(11))).toBe(10);
    expect(improveCutoffRank(info, "soldier", nextGroupStep(5))).toBe(4);
    expect(improveCutoffRank(info, "soldier", nextGroupStep(2))).toBe(1);
  });

  it("scores G1→TT point gain", () => {
    const gain = groupPointGain({
      map: "jump_x",
      class: "soldier",
      type: "map",
      tier: 3,
      rating: 2,
      placement: 11,
      points: plazaPoints(3, 2, 11, "map") ?? 0,
      duration: 20,
    });
    expect(gain?.label).toBe("TT");
    expect(gain?.gain).toBeGreaterThan(0);
  });

  it("resolves R4 improve steps as +0 and fills missing record.points", () => {
    const r4 = groupPointGain({
      map: "jump_x",
      class: "soldier",
      type: "map",
      tier: 3,
      rating: 4,
      placement: 15,
      points: plazaPoints(3, 4, 15, "map") ?? 0,
      duration: 40,
    });
    expect(r4?.label).toBe("G4");
    expect(r4?.gain).toBe(0);

    const inferred = groupPointGain({
      map: "jump_x",
      class: "soldier",
      type: "course",
      tier: 2,
      rating: 3,
      placement: 11,
      points: null,
      duration: 12,
    });
    expect(inferred?.label).toBe("TT");
    expect(inferred?.gain).toBeGreaterThan(0);
  });
});
