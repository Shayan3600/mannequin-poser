import { afterEach, describe, expect, it, vi } from "vitest";
import { searchWikimediaCommons } from "../../../shared/wikimediaClient";

afterEach(() => vi.unstubAllGlobals());

describe("wikimediaClient", () => {
  it("merges three Commons queries, deduplicates records, and preserves source metadata", async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            query: {
              pages: [
                {
                  pageid: 42,
                  title: "File:Seated artist.jpg",
                  imageinfo: [
                    {
                      url: "https://upload.wikimedia.org/full.jpg",
                      thumburl: "https://upload.wikimedia.org/thumb.jpg",
                      descriptionurl: "https://commons.wikimedia.org/wiki/File:Seated_artist.jpg",
                      extmetadata: {
                        Artist: { value: "<b>Ada Lens</b>" },
                        ImageDescription: { value: "<span>A seated artist by a window.</span>" },
                        LicenseShortName: { value: "CC BY-SA 4.0" },
                        LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" },
                      },
                    },
                  ],
                },
              ],
            },
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const results = await searchWikimediaCommons("seated portrait", 50, "Seated");
    const requestUrl = String(fetchMock.mock.calls[0]?.[0]);

    expect(requestUrl).toContain("gsrlimit=40");
    expect(requestUrl).toContain("origin=*");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get("gsrsearch"))).toEqual(
      [
        "seated full body filetype:bitmap",
        "seated portrait filetype:bitmap",
        "sitting photograph filetype:bitmap",
      ],
    );
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: "wikimedia-42",
      title: "Seated artist.jpg",
      alt: "A seated artist by a window.",
      creator: "Ada Lens",
      source: "wikimedia",
      licenseName: "CC BY-SA 4.0",
    });
  });
});
