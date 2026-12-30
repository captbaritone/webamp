import fs from "fs";
import regionParser, { pointPairs } from "./regionParser";

describe("pointPairs", () => {
  it("8", () => {
    expect(
      pointPairs(["1", "0", "275", "0", "275", "115", "1", "115"])
    ).toEqual(["1,0", "275,0", "275,115", "1,115"]);
  });
});

describe("regionParser", () => {
  it("parses the default file as empty", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toEqual({});
  });
  it("parses a complex file", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region1.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toMatchSnapshot();
  });
  it("parses a file with section headers but no info", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region_empty_sections.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toMatchSnapshot();
  });
  it("parses the EVAunit region.txt", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region_eva.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toMatchSnapshot();
  });
  it("parses the iTuned region.txt", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region_ituned.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toMatchSnapshot();
  });
  it("parses a region.txt where the points have leading commas", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region_leading_comma.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toMatchSnapshot();
  });
  it("parses Satellite M's region.txt", () => {
    const regionTxt = fs.readFileSync(
      "./js/__tests__/fixtures/region_satellite.txt",
      "utf8"
    );
    expect(regionParser(regionTxt)).toMatchSnapshot();
  });
  it("accepts tabs between the numbers", () => {
    const regionTxt =
      "[Normal]\nNumPoints=3\t,3\nPointList=0\t,0\t11\t,0\t11\t,1\t,22\t,0\t33\t,0\t33\t,1";
    expect(regionParser(regionTxt)).toEqual({
      normal: ["0,0 11,0 11,1", "22,0 33,0 33,1"],
    });
  });
  it("ignores a comment after the numbers", () => {
    const regionTxt =
      "[Normal]\nNumPoints=3 ; 1 polygon\nPointList=0,0 9,0 9,9 ; 3 points";
    expect(regionParser(regionTxt)).toEqual({ normal: ["0,0 9,0 9,9"] });
  });
  // Winamp shows the whole window in each of these cases.
  it.each([
    ["a polygon has no points", "3,0", "0,0 9,0 9,9"],
    ["a polygon has one point", "3,1", "0,0 9,0 9,9 5,5"],
    ["there are too few points", "3,3", "0,0 9,0 9,9 5,5"],
    ["there are too many points", "3", "0,0 9,0 9,9 5,5"],
    ["a coordinate is missing", "3", "0,0 9,0 9"],
  ])("ignores a section if %s", (_, numPoints, pointList) => {
    const regionTxt = `
[Normal]
NumPoints=${numPoints}
PointList=${pointList}
[Equalizer]
NumPoints=3
PointList=0,0 9,0 9,9
`;
    expect(regionParser(regionTxt)).toEqual({ equalizer: ["0,0 9,0 9,9"] });
  });
});
