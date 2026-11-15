import { describe, it, expect } from "vitest";
import type { Modifier } from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToParentVertically } from "./dnd-modifiers";

type Args = Parameters<Modifier>[0];

function rect(top: number, height: number) {
  return { top, bottom: top + height, height, left: 0, right: 600, width: 600 };
}

function args(y: number, dragging = rect(300, 100), container = rect(100, 500)): Args {
  return {
    transform: { x: 40, y, scaleX: 1, scaleY: 1 },
    draggingNodeRect: dragging,
    containerNodeRect: container,
  } as unknown as Args;
}

describe("restrictToVerticalAxis", () => {
  it("removes horizontal movement and keeps vertical movement", () => {
    expect(restrictToVerticalAxis(args(-45))).toEqual({ x: 0, y: -45, scaleX: 1, scaleY: 1 });
  });
});

describe("restrictToParentVertically", () => {
  // List spans 100-600. The card starts at 300-400, so it can move
  // up 200px (to the top of the list) and down 200px (to the bottom).
  it("leaves movement inside the list alone", () => {
    expect(restrictToParentVertically(args(-150)).y).toBe(-150);
    expect(restrictToParentVertically(args(150)).y).toBe(150);
  });

  it("stops at the top of the list", () => {
    expect(restrictToParentVertically(args(-900)).y).toBe(-200);
  });

  it("stops at the bottom of the list", () => {
    expect(restrictToParentVertically(args(900)).y).toBe(200);
  });

  it("does not touch horizontal movement", () => {
    expect(restrictToParentVertically(args(900)).x).toBe(40);
  });

  it("lets the first card move down only and the last card up only", () => {
    const first = rect(100, 100);
    const last = rect(500, 100);
    expect(restrictToParentVertically(args(-50, first)).y).toBe(0);
    expect(restrictToParentVertically(args(50, first)).y).toBe(50);
    expect(restrictToParentVertically(args(50, last)).y).toBe(0);
    expect(restrictToParentVertically(args(-50, last)).y).toBe(-50);
  });

  it("passes the transform through before anything is measured", () => {
    const unmeasured = { ...args(900), draggingNodeRect: null, containerNodeRect: null } as Args;
    expect(restrictToParentVertically(unmeasured).y).toBe(900);
  });

  it("holds a card that is taller than its list in place", () => {
    expect(restrictToParentVertically(args(80, rect(100, 600), rect(150, 300))).y).toBe(0);
  });
});
