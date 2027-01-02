import { HEADER, PRESET_VALUES } from "./constants.js";
import { EqfData, EqfPreset } from "./types.js";

const PRESET_NAME_LENGTH = 257;
const HEADER_TRAILER_LENGTH = 4; // "<ctrl-z>!--"
const PRESET_RECORD_LENGTH = PRESET_NAME_LENGTH + PRESET_VALUES.length;

export function parser(arrayBuffer: ArrayBuffer): EqfData {
  const data: EqfData = {
    type: "",
    presets: [],
  };
  let i = 0;
  const arr = new Int8Array(arrayBuffer);

  if (arr.length < HEADER.length + HEADER_TRAILER_LENGTH) {
    throw new Error("Invalid .eqf file.");
  }

  // Parse header
  data.type = String.fromCharCode.apply(
    null,
    Array.from(arr.slice(i, HEADER.length))
  );
  if (data.type !== HEADER) {
    throw new Error("Invalid .eqf file.");
  }
  i += HEADER.length;

  // Skip "<ctrl-z>!--"
  i += HEADER_TRAILER_LENGTH;

  // Get the presets
  while (i < arr.length) {
    if (arr.length - i < PRESET_RECORD_LENGTH) {
      throw new Error("Invalid .eqf file.");
    }

    const preset: Partial<EqfPreset> = {};

    // Get the name
    const nameStart = i;
    const nameEnd = nameStart + PRESET_NAME_LENGTH; // Str is fixed length
    // Str is null terminated
    while (i < nameEnd && arr[i] !== 0) {
      i++;
    }
    preset.name = String.fromCharCode.apply(
      null,
      Array.from(arr.slice(nameStart, i), (byte) => byte & 0xff)
    );
    i = nameEnd; // Skip over any unused bytes

    // Get the levels
    PRESET_VALUES.forEach((valueName) => {
      (preset as any)[valueName] = 64 - arr[i++]; // Adjust for inverse values
    });

    data.presets.push(preset as EqfPreset);
  }

  return data;
}
