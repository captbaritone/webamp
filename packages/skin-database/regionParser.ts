/**
 * Copied from the Webamp package (packages/webamp/js/regionParser.ts and
 * parseIni in packages/webamp/js/utils.ts). Keep the two in sync.
 */

interface IniData {
  [section: string]: {
    [key: string]: string;
  };
}

export function pointPairs(arr: string[]): string[] {
  const pairedValues: string[] = [];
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

const sum = (values: number[]): number =>
  values.reduce((total, value) => total + value, 0);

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

const SECTION_REGEX = /^\s*\[(.+?)\]\s*$/;
const PROPERTY_REGEX = /^\s*([^;][^=]*)\s*=\s*(.*)\s*$/;

// Like Windows, and thus Winamp, if a section or a key within a section is
// repeated, the first one is used.
const parseIni = (text: string): IniData => {
  let section: { [key: string]: string }, match;
  return text.split(/[\r\n]+/g).reduce((data: IniData, line) => {
    if ((match = line.match(PROPERTY_REGEX)) && section != null) {
      const key = match[1].trim().toLowerCase();
      const value = match[2]
        // Ignore anything after a second `=`
        // TODO: What if this is inside quotes or escaped?
        .replace(/=.*$/g, "")
        .trim()
        // Strip quotes
        // TODO: What about escaped quotes?
        // TODO: What about unbalanced quotes?
        .replace(/(^")|("$)|(^')|('$)/g, "");
      section[key] ??= value;
    } else if ((match = line.match(SECTION_REGEX))) {
      const name = match[1].trim().toLowerCase();
      section = {};
      data[name] ??= section;
    }
    return data;
  }, {});
};
