import reducer from "../reducers";
import * as Selectors from "../selectors";
import { AppState } from "../types";
import { scrollVolume, setVolume } from "./media";

describe("scrollVolume", () => {
  let state: AppState;
  const dispatch: any = (action: any) =>
    typeof action === "function"
      ? action(dispatch, () => state, {})
      : (state = reducer(state, action));

  function scroll(init: WheelEventInit) {
    const event = new WheelEvent("wheel", { cancelable: true, ...init });
    dispatch(scrollVolume(event));
    return event;
  }

  beforeEach(() => {
    state = reducer(undefined, { type: "@@init" } as any);
    dispatch(setVolume(50));
  });

  it("changes the volume by 5% per notch of a mouse wheel", () => {
    const event = scroll({ deltaY: 100 });
    expect(Selectors.getVolume(state)).toBe(55);
    expect(event.defaultPrevented).toBe(true);

    scroll({ deltaY: -100 });
    scroll({ deltaY: -100 });
    expect(Selectors.getVolume(state)).toBe(45);
  });

  it("adds up the small steps of a trackpad", () => {
    for (let i = 0; i < 20; i++) {
      scroll({ deltaY: 1 });
    }
    expect(Selectors.getVolume(state)).toBe(55);
  });

  it("still reacts to a slow notch on macOS", () => {
    scroll({ deltaY: 4 });
    expect(Selectors.getVolume(state)).toBe(51);
  });

  it("stays between 0 and 100", () => {
    dispatch(setVolume(98));
    scroll({ deltaY: 100 });
    expect(Selectors.getVolume(state)).toBe(100);
    dispatch(setVolume(2));
    scroll({ deltaY: -100 });
    expect(Selectors.getVolume(state)).toBe(0);
  });

  it("takes a full step when the wheel reports lines or pages", () => {
    scroll({ deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE });
    expect(Selectors.getVolume(state)).toBe(55);
    scroll({ deltaY: -1, deltaMode: WheelEvent.DOM_DELTA_PAGE });
    expect(Selectors.getVolume(state)).toBe(50);
  });

  it("leaves pinch and Ctrl + wheel to the browser", () => {
    const event = scroll({ deltaY: 100, ctrlKey: true });
    expect(Selectors.getVolume(state)).toBe(50);
    expect(event.defaultPrevented).toBe(false);
  });
});
