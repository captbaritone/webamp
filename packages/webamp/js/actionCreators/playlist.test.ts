import reducer from "../reducers";
import * as Selectors from "../selectors";
import { AppState } from "../types";
import { cropPlaylist, scrollPlaylistByDelta } from "./playlist";

function stateWithTracks(ids: number[]): AppState {
  let state = reducer(undefined, { type: "@@init" } as any);
  for (const id of ids) {
    state = reducer(state, {
      type: "ADD_TRACK_FROM_URL",
      id,
      url: `https://example.com/${id}.mp3`,
    } as any);
  }
  return state;
}

describe("cropPlaylist", () => {
  it("removes every track that is not selected", () => {
    let state = stateWithTracks([1, 2, 3]);
    state = reducer(state, { type: "CLICKED_TRACK", index: 1 } as any);
    const dispatch = vi.fn();

    cropPlaylist()(dispatch, () => state, {} as any);

    expect(dispatch.mock.calls).toEqual([
      [{ type: "REMOVE_TRACKS", ids: [1, 3] }],
    ]);
  });

  it("does nothing when no track is selected", () => {
    const state = stateWithTracks([1, 2, 3]);
    const dispatch = vi.fn();

    cropPlaylist()(dispatch, () => state, {} as any);

    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe("scrollPlaylistByDelta", () => {
  function scroll(state: AppState, init: WheelEventInit) {
    const event = new WheelEvent("wheel", { cancelable: true, ...init });
    const stopPropagation = vi.spyOn(event, "stopPropagation");
    scrollPlaylistByDelta(event)(
      ((action: any) => {
        state = reducer(state, action);
      }) as any,
      () => state,
      {} as any
    );
    return { state, event, stopPropagation };
  }

  const range = (n: number) => Array.from({ length: n }, (_, i) => i);

  // Four tracks are visible in a playlist window of the default size.
  it.each([10, 100, 1000])(
    "moves three tracks per notch of a mouse wheel with %i tracks",
    (count) => {
      const first = scroll(stateWithTracks(range(count)), { deltaY: 100 });
      expect(Selectors.getScrollOffset(first.state)).toBe(3);
      expect(first.event.defaultPrevented).toBe(true);
      expect(first.stopPropagation).toHaveBeenCalled();

      const second = scroll(first.state, { deltaY: 100 });
      expect(Selectors.getScrollOffset(second.state)).toBe(6);

      const third = scroll(second.state, { deltaY: -100 });
      expect(Selectors.getScrollOffset(third.state)).toBe(3);
    }
  );

  it("adds up the small steps of a trackpad", () => {
    let state = stateWithTracks(range(100));
    for (let i = 0; i < 26; i++) {
      ({ state } = scroll(state, { deltaY: 1 }));
    }
    expect(Selectors.getScrollOffset(state)).toBe(2);
  });

  it("stops at both ends", () => {
    let { state } = scroll(stateWithTracks(range(6)), { deltaY: 100 });
    expect(Selectors.getScrollOffset(state)).toBe(2);
    ({ state } = scroll(state, { deltaY: -100 }));
    expect(Selectors.getScrollOffset(state)).toBe(0);
  });

  it.each([0, 1, 4])("does not move when all %i tracks fit", (count) => {
    const before = stateWithTracks(range(count));
    const { state, event } = scroll(before, { deltaY: 100 });
    expect(state.display.playlistScrollPosition).toBe(0);
    expect(event.defaultPrevented).toBe(true);
  });

  it("takes a full step when the wheel reports lines", () => {
    const { state } = scroll(stateWithTracks(range(10)), {
      deltaY: 3,
      deltaMode: WheelEvent.DOM_DELTA_LINE,
    });
    expect(Selectors.getScrollOffset(state)).toBe(3);
  });

  it("leaves pinch and Ctrl + wheel to the browser", () => {
    const { state, event } = scroll(stateWithTracks(range(10)), {
      deltaY: 100,
      ctrlKey: true,
    });
    expect(Selectors.getScrollOffset(state)).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  });
});
