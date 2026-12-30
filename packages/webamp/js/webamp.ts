import JSZip from "jszip";
import { parseBlob, parseWebStream } from "music-metadata";
import { IMetadataApi, Options } from "./types";
import WebampLazy, { PrivateOptions } from "./webampLazy";

export type * from "./types";

export default class Webamp extends WebampLazy {
  constructor(options: Options & PrivateOptions) {
    super({
      ...options,
      requireJSZip: async () => JSZip,
      // Pass only the functions we use, so the rest of music-metadata can be
      // tree-shaken.
      requireMusicMetadata: async (): Promise<IMetadataApi> => ({
        parseBlob,
        parseWebStream,
      }),
    });
  }
}

// Bit of a hack here. This overwrites the value set in WebampLazy.ts
// @ts-ignore
window.Webamp = Webamp;
