import { expect, test } from "vitest";
import { DEEPEST, depthOf, fieldAt, lengthText, nextStop, stopAt } from "./journey.ts";

test("every point zooms deeper, and seven galaxy-brain answers reach the quark", () => {
  expect(depthOf([])).toBe(0);
  expect(depthOf([0, null, 2])).toBeCloseTo(0.45);
  expect(stopAt(depthOf([5, 5, 5, 5, 5, 5, 5])).name).toBe("Quark");
  expect(stopAt(depthOf([6, 5, 5, 5, 5, 5, 5])).name).toBe("Planck");
  expect(depthOf([6, 6, 6, 6, 6, 6, 6])).toBe(DEEPEST);
});

test("the next stop says how many points away it is", () => {
  expect(nextStop(0)).toEqual({ name: "Leaf", points: 100 });
  expect(nextStop(245)).toEqual({ name: "Cell", points: 55 });
  expect(nextStop(700)).toEqual({ name: "Planck", points: 100 });
  expect(nextStop(800)).toBeNull();
});

test("the field of view shrinks smoothly between stops", () => {
  expect(fieldAt(0)).toBeCloseTo(14);
  expect(fieldAt(7) / 1e-18).toBeCloseTo(1);
  expect(fieldAt(0.5)).toBeLessThan(14);
  expect(fieldAt(0.5)).toBeGreaterThan(0.12);
  expect(fieldAt(12) / 1.6e-35).toBeCloseTo(1);
});

test("lengths read in the unit that fits", () => {
  expect(lengthText(14)).toBe("14.0 m");
  expect(lengthText(0.12)).toBe("12.0 cm");
  expect(lengthText(0.002)).toBe("2.00 mm");
  expect(lengthText(6e-5)).toBe("60.0 µm");
  expect(lengthText(4e-10)).toBe("400 pm");
  expect(lengthText(1e-18)).toBe("1.00 am");
  expect(lengthText(1.6e-35)).toBe("1.6×10⁻³⁵ m");
});
