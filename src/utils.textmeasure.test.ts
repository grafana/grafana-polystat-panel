import { getTextSizeForWidth, getTextSizeForWidthAndHeight, getTextWidth } from './utils';
import { installTextMeasurementStub, measureTextWidth, TextMeasurementStub } from './test-utils/textMeasurement';

// jest-canvas-mock reports TextMetrics.width as text.length no matter the font size, which makes
// font-sizing algorithms behave as if every size measured the same. The stub measures width as
// characters * fontSize * CHAR_WIDTH_FACTOR instead, so the search for a fitting size has a real
// threshold to find, and counts every measureText call it makes.
let stub: TextMeasurementStub;

beforeEach(() => {
  stub = installTextMeasurementStub();
});

afterEach(() => {
  stub.restore();
});

describe('getTextWidth canvas reuse', () => {
  it('creates at most one canvas no matter how many measurements run', () => {
    const createElementSpy = jest.spyOn(document, 'createElement');
    let canvasCalls: unknown[][] = [];
    try {
      for (let fontSize = 6; fontSize < 56; fontSize++) {
        getTextWidth('sample text', `${fontSize}px Inter`);
      }
      // read the calls before restoring: mockRestore() clears mock.calls
      canvasCalls = createElementSpy.mock.calls.filter((call) => call[0] === 'canvas');
    } finally {
      createElementSpy.mockRestore();
    }
    expect(canvasCalls.length).toBeLessThanOrEqual(1);
  });
});

describe('font size search cost', () => {
  it('bounds the measurements needed to find the largest fitting font size', () => {
    stub.reset();
    // 'Temperature' (11 chars) cannot fit at 240px in 80px, so the full search runs. Width model:
    // 11 chars * 0.55 px/char/px = 6.05 px per font px, so 12px is the largest fit in the 78px
    // adjusted width (13px would measure 78.65px).
    const size = getTextSizeForWidthAndHeight('Temperature', '?px Inter', 80, 40, 6, 240);
    expect(size).toBe(12);
    expect(stub.getCount()).toBeLessThanOrEqual(12);
  });

  it('bounds the measurements for the width-only variant', () => {
    stub.reset();
    // adjusted width 80 - max(2, round(80 * 0.05)) = 76px; 12px measures 72.6px, 13px 78.65px
    const size = getTextSizeForWidth('Temperature', '?px Inter', 80, 6, 240);
    expect(size).toBe(12);
    expect(stub.getCount()).toBeLessThanOrEqual(12);
  });

  it('keeps the early return when the text already fits at the maximum size', () => {
    stub.reset();
    // 'A' measures 132px at 240px, inside the 196px adjusted width, and 240 fits the height
    expect(getTextSizeForWidthAndHeight('A', '?px Inter', 200, 240, 6, 240)).toBe(240);
    expect(stub.getCount()).toBeLessThanOrEqual(2);
  });
});

/**
 * Verbatim copies of the pre-optimization linear scans. They are the oracle: whatever search
 * strategy the implementation uses, it must return the same sizes for every input.
 */
const linearScanSizeForWidthAndHeight = (
  text: string,
  font: string,
  width: number,
  height: number,
  minFontPx: number,
  maxFontPx: number
) => {
  let w = measureTextWidth(text, font.replace('?', String(maxFontPx)));
  width = Math.round(width * 0.98);
  if (w <= width && maxFontPx <= height) {
    return maxFontPx;
  }
  for (let fontSize = maxFontPx; fontSize >= minFontPx; fontSize--) {
    w = measureTextWidth(text, font.replace('?', String(fontSize)));
    if (w < width && fontSize <= height) {
      return Math.ceil(fontSize);
    }
  }
  return 0;
};

const linearScanSizeForWidth = (text: string, font: string, width: number, minFontPx: number, maxFontPx: number) => {
  let w = measureTextWidth(text, font.replace('?', String(maxFontPx)));
  if (w <= width) {
    return maxFontPx;
  }
  width = width - Math.max(2, Math.round(width * 0.05));
  for (let fontSize = maxFontPx; fontSize >= minFontPx; fontSize--) {
    w = measureTextWidth(text, font.replace('?', String(fontSize)));
    if (w < width) {
      return Math.ceil(fontSize);
    }
  }
  return 0;
};

describe('font size equivalence with the linear scan', () => {
  const texts = ['A', 'test text', 'Temperature', 'a-very-long-metric-name-here', '1,234,567.89'];
  const widths = [4, 10, 37, 80, 120, 200, 333];
  const heights = [5, 6, 17, 30.5, 47.25, 120, 240];
  const maxFonts = [24, 100, 240];
  const fonts = ['?px Inter', 'bold ?px Inter'];

  it('returns the same size as the linear scan when height is a constraint', () => {
    const mismatches: string[] = [];
    for (const text of texts) {
      for (const width of widths) {
        for (const height of heights) {
          for (const maxFont of maxFonts) {
            for (const font of fonts) {
              const actual = getTextSizeForWidthAndHeight(text, font, width, height, 6, maxFont);
              const expected = linearScanSizeForWidthAndHeight(text, font, width, height, 6, maxFont);
              if (actual !== expected) {
                mismatches.push(
                  `"${text}" width=${width} height=${height} max=${maxFont} font="${font}": got ${actual}, want ${expected}`
                );
              }
            }
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('returns the same size as the linear scan when only width is a constraint', () => {
    const mismatches: string[] = [];
    for (const text of texts) {
      for (const width of widths) {
        for (const maxFont of maxFonts) {
          for (const font of fonts) {
            const actual = getTextSizeForWidth(text, font, width, 6, maxFont);
            const expected = linearScanSizeForWidth(text, font, width, 6, maxFont);
            if (actual !== expected) {
              mismatches.push(
                `"${text}" width=${width} max=${maxFont} font="${font}": got ${actual}, want ${expected}`
              );
            }
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
