// @types/react is still on v18, which does not declare React 19's `act`.
// @ts-ignore
import { act } from "react";
import { createRoot } from "react-dom/client";
import ClipPaths from "./ClipPaths";

// Tell React that this environment supports `act`.
// @ts-ignore
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it("draws all polygons as one path, so they can cut holes in each other", () => {
  const root = createRoot(document.createElement("div"));
  const polygons = ["0,0 9,0 9,9 0,9", "3,3 3,6 6,6 6,3"];
  act(() =>
    root.render(
      <ClipPaths>{{ normal: { polygons, width: 10, height: 10 } }}</ClipPaths>
    )
  );
  const clipPath = document.getElementById("normal")!;
  expect(clipPath.children.length).toBe(1);
  expect(clipPath.children[0].getAttribute("d")).toBe(
    "M0,0 9,0 9,9 0,9ZM3,3 3,6 6,6 6,3Z"
  );
  act(() => root.unmount());
});
