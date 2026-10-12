import * as React from "react";
import type JSZip from "jszip";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";

import {
  Store,
  AppState,
  Track,
  LoadedURLTrack,
  Middleware,
  ButterchurnOptions,
  PartialState,
  Options,
  MediaStatus,
  PlaylistTrack,
  PlayerMediaStatus,
  IMetadataApi,
  Preset,
} from "./types";
import getStore from "./store";
import App from "./components/App";
import { bindHotkeys } from "./hotkeys";
import Media, { IMedia, IMediaClass } from "./media";
import * as Selectors from "./selectors";
import * as Actions from "./actionCreators";

import { LOAD_STYLE } from "./constants";
import * as FileUtils from "./fileUtils";

import Emitter from "./emitter";

import Disposable from "./Disposable";
import enableMediaSession from "./mediaSession.js";

export interface PrivateOptions {
  __initialState?: PartialState;
  __customMiddlewares?: Middleware[];
  __butterchurnOptions?: ButterchurnOptions;
  // This is used by https://winampify.io/ to proxy through to Spotify's API.
  __customMediaClass?: IMediaClass;
}

export interface InjectableDependencies {
  requireJSZip: () => Promise<JSZip>;
  requireMusicMetadata: () => Promise<IMetadataApi>;
  requireButterchurnPresets?: () => Promise<Preset[]>;
}

class Webamp {
  static VERSION = "2.3.1";
  _actionEmitter: Emitter;
  _root: ReactDOM.Root | null;
  _disposable: Disposable;
  // TODO: Make this _private
  options: Options & PrivateOptions & InjectableDependencies;

  media: IMedia; // TODO: Make this _private
  store: Store; // TODO: Make this _private

  /**
   * Returns a true if the current browser supports the features that Webamp depends upon.
   *
   * It is recommended to check this before you attempt to instantiate an instance of Winamp.
   */
  static browserIsSupported(): boolean {
    const supportsAudioApi = !!(
      window.AudioContext ||
      // @ts-ignore
      window.webkitAudioContext
    );
    const supportsCanvas = !!window.document.createElement("canvas").getContext;
    const supportsPromises = typeof Promise !== "undefined";
    return supportsAudioApi && supportsCanvas && supportsPromises;
  }

  constructor(options: Options & PrivateOptions & InjectableDependencies) {
    this._root = null;
    this._disposable = new Disposable();
    this._actionEmitter = new Emitter();
    this.options = options;
    const {
      initialTracks,
      initialSkin,
      availableSkins,
      enableHotkeys = false,
      zIndex,
      requireJSZip,
      requireMusicMetadata,
      requireButterchurnPresets,
      handleTrackDropEvent,
      handleAddUrlEvent,
      handleLoadListEvent,
      handleSaveListEvent,
      enableDoubleSizeMode,
      __butterchurnOptions,
      __customMediaClass,
    } = this.options;

    const butterchurnOptions = __butterchurnOptions;

    if (requireButterchurnPresets != null) {
      if (butterchurnOptions == null) {
        throw new Error(
          "You must pass `__butterchurnOptions` if you are using `requireButterchurnPresets`."
        );
      }
      butterchurnOptions.getPresets = requireButterchurnPresets;
    }

    // TODO: Make this much cleaner.
    let convertPreset = null;
    if (butterchurnOptions != null) {
      const { importConvertPreset, presetConverterEndpoint } =
        butterchurnOptions;

      if (importConvertPreset != null && presetConverterEndpoint != null) {
        convertPreset = async (file: File): Promise<Object> => {
          const { convertPreset: convert } = await importConvertPreset();
          return convert(
            await FileUtils.genStringFromFileReference(file),
            presetConverterEndpoint
          );
        };
      }
    }

    // TODO: Validate required options.

    this.media = new (__customMediaClass || Media)();
    this.store = getStore(
      this.media,
      this._actionEmitter,
      this.options.__customMiddlewares,
      this.options.__initialState,
      {
        requireJSZip,
        requireMusicMetadata,
        convertPreset,
        // @ts-ignore Typescript is drunk.
        handleTrackDropEvent,
        handleAddUrlEvent,
        handleLoadListEvent,
        handleSaveListEvent,
        createObjectURL: (blob: Blob) => {
          const url = URL.createObjectURL(blob);
          // Work that finishes after dispose (say, reading a track's tags)
          // gets a URL that's already revoked.
          if (this._disposable.disposed) {
            URL.revokeObjectURL(url);
          } else {
            this._disposable.add(() => URL.revokeObjectURL(url));
          }
          return url;
        },
      }
    ) as Store;

    if (options.enableMediaSession) {
      this._disposable.add(enableMediaSession(this));
    }

    if (enableDoubleSizeMode) {
      this.store.dispatch(Actions.toggleDoubleSizeMode());
    }

    if (navigator.onLine) {
      this.store.dispatch({ type: "NETWORK_CONNECTED" });
    } else {
      this.store.dispatch({ type: "NETWORK_DISCONNECTED" });
    }

    if (zIndex != null) {
      this.store.dispatch({ type: "SET_Z_INDEX", zIndex });
    }

    if (butterchurnOptions) {
      this.store.dispatch({
        type: "ENABLE_MILKDROP",
        open: butterchurnOptions.butterchurnOpen,
      });
      this.store.dispatch(Actions.initializePresets(butterchurnOptions));
    }

    const handleOnline = () =>
      this.store.dispatch({ type: "NETWORK_CONNECTED" });
    const handleOffline = () =>
      this.store.dispatch({ type: "NETWORK_DISCONNECTED" });

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    this._disposable.add(() => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    });

    if (initialSkin) {
      this.store.dispatch(Actions.setSkinFromUrl(initialSkin.url));
    } else {
      // We are using the default skin.
      this.store.dispatch({ type: "LOADED" });
    }

    if (initialTracks) {
      this._bufferTracks(initialTracks);
    }

    // @ts-ignore
    if (options.avaliableSkins != null) {
      console.warn(
        "The misspelled option `avaliableSkins` is deprecated. Please use `availableSkins` instead."
      );
      // @ts-ignore
      this.store.dispatch({
        type: "SET_AVAILABLE_SKINS",
        // @ts-ignore
        skins: options.avaliableSkins,
      });
    } else if (availableSkins != null) {
      this.store.dispatch({
        type: "SET_AVAILABLE_SKINS",
        skins: availableSkins,
      });
    }

    this.store.dispatch(Actions.setWindowLayout(options.windowLayout));

    // Scoped hotkeys are bound by `<App />`, since they are attached to
    // Webamp's DOM node.
    if (enableHotkeys === true) {
      this._disposable.add(bindHotkeys(this.store.dispatch));
    }
  }

  /**
   * Play the current track.
   */
  play(): void {
    this.store.dispatch(Actions.play());
  }

  /**
   * Pause the current track.
   */
  pause(): void {
    this.store.dispatch(Actions.pause());
  }

  /**
   * Stop the currently playing audio. Equivalent to pressing the "stop" button.
   */
  stop(): void {
    this.store.dispatch(Actions.stop());
  }

  /**
   * Set volume from 0 - 100.
   */
  setVolume(volume: number): void {
    this.store.dispatch(Actions.setVolume(volume));
  }

  /**
   * Seek backward n seconds in the current track.
   */
  seekBackward(seconds: number) {
    this.store.dispatch(Actions.seekBackward(seconds));
  }

  /**
   * Seek forward n seconds in the current track.
   */
  seekForward(seconds: number) {
    this.store.dispatch(Actions.seekForward(seconds));
  }

  /**
   * Seek to a given time within the current track.
   */
  seekToTime(seconds: number) {
    this.store.dispatch(Actions.seekToTime(seconds));
  }

  /**
   * Check if shuffle is enabled.
   */
  isShuffleEnabled(): boolean {
    return Selectors.getShuffle(this.store.getState());
  }

  /**
   * Toggle shuffle mode between enabled and disabled.
   */
  toggleShuffle(): void {
    this.store.dispatch(Actions.toggleShuffle());
  }

  /**
   * Check if repeat is enabled.
   */
  isRepeatEnabled(): boolean {
    return Selectors.getRepeat(this.store.getState());
  }

  /**
   * Toggle repeat mode between enabled and disabled.
   */
  toggleRepeat(): void {
    this.store.dispatch(Actions.toggleRepeat());
  }

  /**
   * Play the next track.
   */
  nextTrack(): void {
    this.store.dispatch(Actions.next());
  }

  /**
   * Play the previous track.
   */
  previousTrack(): void {
    this.store.dispatch(Actions.previous());
  }

  /**
   * Set the current track to a specific track in the playlist by zero-based index.
   *
   * Note: If Webamp is currently playing, the track will begin playing. If
   * Webamp is not playing, the track will not start playing. You can use
   * `webamp.pause()` before calling this method or `webamp.play()` after
   * calling this method to control whether the track starts playing.
   */
  setCurrentTrack(index: number): void {
    this.store.dispatch(Actions.playTrack(index));
  }

  /**
   * Add an array of `Track`s to the end of the playlist.
   */
  appendTracks(tracks: Track[]): void {
    const nextIndex = Selectors.getTrackCount(this.store.getState());
    this.store.dispatch(
      Actions.loadMediaFiles(tracks, LOAD_STYLE.NONE, nextIndex)
    );
  }

  /**
   * Replace the playlist with an array of `Track`s and begin playing the first track.
   */
  setTracksToPlay(tracks: Track[]): void {
    this.store.dispatch(Actions.loadMediaFiles(tracks, LOAD_STYLE.PLAY));
  }

  /**
   * Replace the playlist with an array of `Track`s without starting playback.
   * Any current playback is stopped, and the first track is loaded so that it
   * is ready to play.
   */
  setTracks(tracks: Track[]): void {
    this.store.dispatch(Actions.removeAllTracks());
    this.store.dispatch(Actions.loadMediaFiles(tracks, LOAD_STYLE.BUFFER));
  }

  /**
   * Update the name and/or metadata of the track at `index` in the playlist,
   * without reloading it. `metaData` replaces any metadata the track already
   * has, including metadata read from the file itself.
   */
  updateTrack(
    index: number,
    update: Pick<Track, "defaultName" | "metaData">
  ): void {
    const track = this.getPlaylistTracks()[index];
    if (track == null) {
      throw new Error(`No track at index ${index}`);
    }
    const { defaultName, metaData } = update;
    if (defaultName != null) {
      this.store.dispatch({
        type: "SET_TRACK_DEFAULT_NAME",
        id: track.id,
        defaultName,
      });
    }
    if (metaData != null) {
      const { artist, title, album, albumArtUrl } = metaData;
      this.store.dispatch({
        type: "SET_MEDIA_TAGS",
        id: track.id,
        artist,
        title,
        album,
        albumArtUrl,
      });
    }
  }

  /**
   * Get the current playlist in order.
   */
  getPlaylistTracks(): PlaylistTrack[] {
    return Selectors.getPlaylistTracks(this.store.getState());
  }

  /**
   * Get the current "playing" status.
   */
  getMediaStatus(): MediaStatus {
    return Selectors.getMediaStatus(this.store.getState());
  }

  /**
   * Get the current "playing" status of the player. Similar to
   * `getMediaStatus()`, but can differentiate between different reasons why the
   * player might not be playing, such as "ENDED" when the end of the playlist
   * has been reached or "CLOSED" when the player has been closed.
   */
  getPlayerMediaStatus(): PlayerMediaStatus {
    return Selectors.getPlayerMediaStatus(this.store.getState());
  }

  /**
   * A callback which will be called when Webamp is _about to_ close. Returns an
   * "unsubscribe" function. The callback will be passed a `cancel` function
   * which you can use to conditionally prevent Webamp from being closed.
   *
   * @returns An "unsubscribe" function. Useful if at some point in the future you want to stop listening to these events.
   */
  onWillClose(cb: (cancel: () => void) => void): () => void {
    return this._actionEmitter.on("CLOSE_REQUESTED", (action) => {
      cb((action as any).cancel);
    });
  }

  /**
   * A callback which will be called when Webamp is closed.
   *
   * @returns An "unsubscribe" function. Useful if at some point in the future you want to stop listening to these events.
   */
  onClose(cb: () => void): () => void {
    return this._actionEmitter.on("CLOSE_WINAMP", cb);
  }

  /**
   * A callback which will be called when the current track fails to load or
   * play, for example because it could not be fetched or decoded. Webamp then
   * continues as if the track had ended.
   *
   * The callback is passed the `code` of the underlying
   * [`MediaError`](https://developer.mozilla.org/en-US/docs/Web/API/MediaError/code).
   *
   * @returns An "unsubscribe" function. Useful if at some point in the future you want to stop listening to these events.
   */
  onMediaError(cb: (error: { code: number }) => void): () => void {
    return this._actionEmitter.on("MEDIA_ERROR", (action) => {
      cb({ code: action.code });
    });
  }

  /**
   * Equivalent to selecting "Close" from Webamp's options menu. Once closed,
   * you can open it again with `.reopen()`.
   */
  close(): void {
    this.store.dispatch(Actions.close());
  }

  /**
   * After `.close()`ing this instance, you can reopen it by calling this method.
   */
  reopen(): void {
    this.store.dispatch(Actions.open());
  }

  /**
   * A callback which will be called when a new track starts loading.
   *
   * This can happen on startup when the first track starts buffering, or when a
   * subsequent track starts playing.  The callback will be called with an
   * object `({url: 'https://example.com/track.mp3'})` containing the URL of the
   * track.
   *
   * Note: If the user drags in a track, the URL may be an ObjectURL.
   *
   * @returns An "unsubscribe" function. Useful if at some point in the future
   * you want to stop listening to these events.
   */
  onTrackDidChange(cb: (trackInfo: LoadedURLTrack | null) => void): () => void {
    let previousTrackId: number | null = null;
    // Its own scope, so unsubscribing early doesn't leave a teardown behind.
    const scope = this._disposable.child();
    scope.add(
      this.store.subscribe(() => {
        const state = this.store.getState();
        const trackId = Selectors.getCurrentlyPlayingTrackIdIfLoaded(state);
        if (trackId === previousTrackId) {
          return;
        }
        previousTrackId = trackId;
        cb(trackId == null ? null : Selectors.getCurrentTrackInfo(state));
      })
    );
    return () => scope.dispose();
  }

  /**
   * A callback which will be called when Webamp is minimized.
   *
   * @returns An "unsubscribe" function. Useful if at some point in the future you want to stop listening to these events.
   */
  onMinimize(cb: () => void): () => void {
    return this._actionEmitter.on("MINIMIZE_WINAMP", cb);
  }

  /**
   * Set the skin to use. This can be a URL or a base64 encoded string. The skin
   * will be loaded asynchronously.
   *
   * NOTE: If the URL is not on the same domain as the page, you will need to consider CORS.
   * https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
   */
  setSkinFromUrl(url: string): void {
    this.store.dispatch(Actions.setSkinFromUrl(url));
    // TODO: Should this return a promise?
    // return this.skinIsLoaded(); ??
  }

  /**
   * Returns a promise that resolves when the skin is done loading.
   */
  async skinIsLoaded(): Promise<void> {
    // Wait for the skin to load.
    await this.storeHas((state) => !state.display.loading);
    // We attempt to pre-resolve these promises before we declare the skin
    // loaded. That's because `<EqGraph>` needs these in order to render fully.
    // As long as these are resolved before we attempt to render, we can ensure
    // that we will have all the data we need on first paint.
    //
    // Note: This won't help for non-initial skin loads.
    await Promise.all([
      Selectors.getPreampLineImage(this.store.getState()),
      Selectors.getLineColorsImage(this.store.getState()),
    ]);
    return;
  }

  /**
   * Webamp will wait until it has fetched the skin and fully parsed it and then render itself.
   *
   * Webamp is rendered into a new DOM node at the end of the <body> tag with the id `#webamp`.
   *
   * Webamp will position itself on top of the center of the given DOM node.
   *
   * @returns A promise is returned which will resolve after the render is complete.
   */
  async renderWhenReady(node: HTMLElement): Promise<void> {
    return this._render(node, false);
  }

  /**
   * Webamp will wait until it has fetched the skin and fully parsed it and then render itself.
   *
   * Webamp will render itself as a child of the given DOM node and position
   * itself in the center of that node.
   *
   * @returns A promise is returned which will resolve after the render is complete.
   */
  async renderInto(node: HTMLElement): Promise<void> {
    if (getComputedStyle(node)?.position === "static") {
      throw new Error(
        "Webamp Error: The DOM node passed to renderInto must have a non-static position."
      );
    }
    return this._render(node, true);
  }

  async _render(node: HTMLElement, contained: boolean): Promise<void> {
    this.store.dispatch(Actions.centerWindowsInContainer(node, contained));
    await this.skinIsLoaded();
    if (this._disposable.disposed) {
      return;
    }
    if (this._root != null) {
      throw new Error("Cannot render a Webamp instance twice");
    }
    this._root = ReactDOM.createRoot(node);
    this._disposable.add(() => {
      if (this._root != null) {
        this._root.unmount();
        this._root = null;
      }
    });

    let onMount: (() => void) | undefined;
    const mountPromise = new Promise<void>((resolve) => {
      onMount = resolve;
    });

    this._root.render(
      <Provider store={this.store}>
        <App
          media={this.media}
          filePickers={this.options.filePickers || []}
          scopedHotkeys={this.options.enableHotkeys === "scoped"}
          onMount={onMount}
          parentDomNode={contained ? node : document.body}
        />
      </Provider>
    );
    await mountPromise;
  }

  /**
   * **Note:** _This method is not fully functional. It is currently impossible to
   * clean up a Winamp instance. This method makes an effort, but it still leaks
   * the whole instance. In the future the behavior of this method will improve,
   * so you might as well call it._
   *
   * When you are done with a Webamp instance, call this method and Webamp will
   * attempt to clean itself up to avoid memory leaks.
   */
  dispose(): void {
    this.media.dispose();
    this._actionEmitter.dispose();
    this._disposable.dispose();
  }

  __onStateChange(cb: () => void): () => void {
    // Its own scope, so unsubscribing early doesn't leave a teardown behind.
    const scope = this._disposable.child();
    scope.add(this.store.subscribe(cb));
    return () => scope.dispose();
  }

  /**
   * Wait for the store to match a predicate condition.
   * Returns a promise that resolves when the condition is met.
   * If the instance is disposed, the promise will be rejected.
   */
  private storeHas(predicate: (state: AppState) => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      if (predicate(this.store.getState())) {
        resolve();
        return;
      }
      // This is called on every skin load, so it gets its own scope, which
      // ends with the wait rather than living as long as Webamp.
      const scope = this._disposable.child();
      // Once resolved this is a no-op, so it only rejects if Webamp is disposed
      // first.
      scope.add(() =>
        reject(new Error("Store was disposed before condition was met."))
      );
      scope.add(
        this.store.subscribe(() => {
          if (predicate(this.store.getState())) {
            resolve();
            scope.dispose();
          }
        })
      );
    });
  }

  _bufferTracks(tracks: Track[]): void {
    const nextIndex = Selectors.getTrackCount(this.store.getState());
    this.store.dispatch(
      Actions.loadMediaFiles(tracks, LOAD_STYLE.BUFFER, nextIndex)
    );
  }
}

// @ts-ignore
window.Webamp = Webamp;

export default Webamp;
