import { afterEach, describe, expect, it, vi } from "vitest";
import { genMediaTags } from "./fileUtils";

describe("genMediaTags", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mockFetch(headers: Record<string, string> = {}) {
    const cancel = vi.fn();
    const body = new ReadableStream({ cancel });
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      body,
      headers: new Headers(headers),
    }));
    return { body, cancel };
  }

  it("does not request the duration, which requires reading the whole file", async () => {
    mockFetch();
    const parseWebStream = vi.fn(async () => ({}));
    const parseBlob = vi.fn(async () => ({}));
    const musicMetadata = { parseWebStream, parseBlob } as any;

    await genMediaTags("https://example.com/a.mp3", musicMetadata);
    await genMediaTags(new Blob([]), musicMetadata);

    const options = { skipPostHeaders: true };
    expect(parseWebStream).toHaveBeenCalledWith(
      expect.anything(),
      undefined,
      options
    );
    expect(parseBlob).toHaveBeenCalledWith(expect.anything(), options);
  });

  it("stops downloading once the tags are read", async () => {
    const { cancel } = mockFetch();
    const metadata = { common: { title: "Title" } };
    const musicMetadata = { parseWebStream: async () => metadata } as any;

    const result = await genMediaTags("/a.mp3", musicMetadata);

    expect(result).toBe(metadata);
    expect(cancel).toHaveBeenCalled();
  });

  it("stops downloading if the tags can not be read", async () => {
    const { cancel } = mockFetch();
    const musicMetadata = {
      parseWebStream: async () => {
        throw new Error("Unsupported");
      },
    } as any;

    await expect(genMediaTags("/a.mp3", musicMetadata)).rejects.toThrow(
      "Unsupported"
    );
    expect(cancel).toHaveBeenCalled();
  });

  it.each([
    [{ "Content-Length": "1234" }, { size: 1234 }],
    [{}, undefined],
    [{ "Content-Length": "invalid" }, undefined],
    // The length is that of the compressed data
    [{ "Content-Length": "1234", "Content-Encoding": "gzip" }, undefined],
  ])("with headers %j passes %j as file info", async (headers, fileInfo) => {
    const { body } = mockFetch(headers as Record<string, string>);
    const parseWebStream = vi.fn(async () => ({}));

    await genMediaTags("/a.mp3", { parseWebStream } as any);

    expect(parseWebStream).toHaveBeenCalledWith(
      body,
      fileInfo,
      expect.anything()
    );
  });

  it.each([
    ["cors", 2],
    ["basic", 1],
  ])(
    "reads a response of type %s at most %d times if it can not be parsed",
    async (type, times) => {
      const fetch = vi.fn(async () => ({
        ok: true,
        type,
        body: new ReadableStream(),
        headers: new Headers({ "Content-Length": "1234" }),
      }));
      vi.stubGlobal("fetch", fetch);
      const parseWebStream = vi.fn(async () => {
        throw new Error("Unsupported");
      });

      await expect(
        genMediaTags("/a.mp3", { parseWebStream } as any)
      ).rejects.toThrow("Unsupported");

      expect(fetch).toHaveBeenCalledTimes(times);
      const sizes = parseWebStream.mock.calls.map((args: any[]) => args[1]);
      expect(sizes).toEqual([{ size: 1234 }, undefined].slice(0, times));
    }
  );
});
