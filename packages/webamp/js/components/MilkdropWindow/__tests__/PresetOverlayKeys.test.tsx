// @types/react is still on v18, which does not declare React 19's `act`.
// @ts-ignore
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { Provider } from "react-redux";
import {
  legacy_createStore as createStore,
  applyMiddleware,
  Middleware,
  StoreEnhancer,
} from "redux";
import { thunk } from "redux-thunk";
import reducer from "../../../reducers";
import { WINDOWS } from "../../../constants";
import FocusTarget from "../../FocusTarget";
import PresetOverlay from "../PresetOverlay";

// Tell React that this environment supports `act`.
// @ts-ignore
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SELECTED_COLOR = "rgb(255, 80, 80)";
const NAMES = [
  "Eo.S. - glowsticks",
  "Geiss - Artifact 01",
  "Geiss - Bipolar",
  "lit claw",
  "Rovastar - Harlequin",
  "TonyMilkdrop - Leonardo",
];

let container: HTMLDivElement;
let root: Root;
let windowKeyDown: ReturnType<typeof vi.fn>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  windowKeyDown = vi.fn();

  const enhancer = applyMiddleware(thunk as Middleware) as StoreEnhancer;
  const store = createStore(reducer, undefined, enhancer);
  store.dispatch({
    type: "GOT_BUTTERCHURN_PRESETS",
    presets: NAMES.map((name) => ({ type: "UNRESOLVED", name })),
  } as any);
  act(() =>
    root.render(
      <Provider store={store}>
        <FocusTarget windowId={WINDOWS.MILKDROP} onKeyDown={windowKeyDown}>
          <PresetOverlay width={400} height={400} />
        </FocusTarget>
      </Provider>
    )
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function press(key: string, init?: KeyboardEventInit) {
  act(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, ...init })
    );
  });
}

function rows() {
  return Array.from(container.querySelectorAll("li"));
}

function selected() {
  return rows().find((row) => row.style.color === SELECTED_COLOR)?.textContent;
}

describe("PresetOverlay letter keys", () => {
  it("jumps to the first preset starting with the letter and keeps the list whole", () => {
    expect(selected()).toBe("Load Local Directory");
    press("g");
    expect(selected()).toBe("Geiss - Artifact 01");
    expect(rows()).toHaveLength(NAMES.length + 1);
    // Pressing it again stays on the first match, as in MilkDrop.
    press("G");
    expect(selected()).toBe("Geiss - Artifact 01");
  });

  it("doesn't move when no preset starts with the letter", () => {
    press("g");
    press("z");
    expect(selected()).toBe("Geiss - Artifact 01");
  });

  it("takes letters that are Milkdrop window hotkeys", () => {
    press("l");
    expect(selected()).toBe("lit claw");
    press("t");
    expect(selected()).toBe("TonyMilkdrop - Leonardo");
    press("r");
    expect(selected()).toBe("Rovastar - Harlequin");
    expect(windowKeyDown).not.toHaveBeenCalled();
  });

  it("leaves other keys and modified letters to the window", () => {
    press("g");
    press("t", { ctrlKey: true });
    press("1");
    expect(selected()).toBe("Geiss - Artifact 01");
    expect(windowKeyDown).toHaveBeenCalledTimes(2);
  });
});
