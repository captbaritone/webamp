import JSZip from "jszip";
import {
  createParser,
  flacParserLoader,
  matroskaParserLoader,
  mp4ParserLoader,
  mpegParserLoader,
  oggParserLoader,
  riffParserLoader,
} from "music-metadata/parsers";
import { IMetadataApi, Options } from "./types";
import WebampLazy, { PrivateOptions } from "./webampLazy";

export type * from "./types";

// Only the formats which all major browsers can play, so the parsers for the
// others are left out of the bundle.
const { parseBlob, parseWebStream } = createParser([
  mpegParserLoader, // MP3, AAC
  mp4ParserLoader, // MP4, M4A
  flacParserLoader,
  oggParserLoader, // Vorbis, Opus
  matroskaParserLoader, // WebM
  riffParserLoader, // WAV
]);

export default class Webamp extends WebampLazy {
  constructor(options: Options & PrivateOptions) {
    super({
      ...options,
      requireJSZip: async () => JSZip,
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
