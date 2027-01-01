/**
 * Deterministic canvas text measurement for tests.
 *
 * jest-canvas-mock reports TextMetrics.width as text.length no matter the font size, which makes
 * font-sizing algorithms behave as if every size measured the same. This stub measures width as
 * characters * fontSize * CHAR_WIDTH_FACTOR instead, so the search for a fitting size has a real
 * threshold to find, and counts every measureText call it makes.
 */
export const CHAR_WIDTH_FACTOR = 0.55;

/** Width of `text` rendered at the font size carried by `font` (e.g. "bold 53px Inter"). */
export const measureTextWidth = (text: string, font: string, charWidthFactor: number = CHAR_WIDTH_FACTOR): number => {
  const match = font.match(/(\d+(?:\.\d+)?)px/);
  const fontSize = match ? parseFloat(match[1]) : 0;
  return text.length * fontSize * charWidthFactor;
};

export interface TextMeasurementStubOptions {
  charWidthFactor?: number;
}

export interface TextMeasurementStub {
  getCount: () => number;
  reset: () => void;
  restore: () => void;
}

export const installTextMeasurementStub = (options: TextMeasurementStubOptions = {}): TextMeasurementStub => {
  const charWidthFactor = options.charWidthFactor ?? CHAR_WIDTH_FACTOR;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  let count = 0;

  const stubGetContext = function (this: HTMLCanvasElement, contextId: string) {
    if (contextId !== '2d') {
      return (originalGetContext as any).call(this, contextId);
    }
    const context = {
      font: '',
      measureText(text: string) {
        count++;
        return { width: measureTextWidth(text, context.font, charWidthFactor) };
      },
    };
    return context as unknown as CanvasRenderingContext2D;
  };

  HTMLCanvasElement.prototype.getContext = stubGetContext as any;

  return {
    getCount: () => count,
    reset: () => {
      count = 0;
    },
    restore: () => {
      HTMLCanvasElement.prototype.getContext = originalGetContext;
    },
  };
};
