import { parseIni, sum } from "./utils";

export function pointPairs(arr: string[]) {
  const pairedValues = [];
  for (let i = 0; i < arr.length; i += 2) {
    pairedValues.push(`${arr[i]},${arr[i + 1]}`);
  }
  return pairedValues;
}

// Numbers can be separated by commas, spaces or tabs. Like Winamp, stop at
// anything else, such as a trailing comment.
function parseNumbers(value: string): string[] {
  const [numbers] = value.split(/[^-\d,\s]/);
  return numbers.match(/-?\d+/g) ?? [];
}

type RegionData = { [section: string]: string[] };

export default function regionParser(regionStr: string): RegionData {
  const iniData = parseIni(regionStr);
  const data: RegionData = {};
  Object.keys(iniData).forEach((section) => {
    const { numpoints, pointlist } = iniData[section];
    if (!numpoints || !pointlist) {
      return;
    }
    const pointCounts = parseNumbers(numpoints).map(Number);
    const coordinates = parseNumbers(pointlist);
    // Like Winamp, ignore the whole section, which leaves the window
    // unclipped, if any polygon has fewer than two points or if the number of
    // points does not add up.
    if (
      !pointCounts.length ||
      pointCounts.some((count) => count < 2) ||
      coordinates.length !== sum(pointCounts) * 2
    ) {
      return;
    }
    const points = pointPairs(coordinates);
    let pointIndex = 0;
    data[section] = pointCounts.map((count) => {
      const polygon = points.slice(pointIndex, pointIndex + count).join(" ");
      pointIndex += count;
      return polygon;
    });
  });

  return data;
}
