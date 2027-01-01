import React from 'react';
import { render } from '@testing-library/react';

import { Polystat } from './Polystat';
import { createPolystatModel, createPolystatOptions } from '../test-utils/factory';
import { installTextMeasurementStub, TextMeasurementStub } from '../test-utils/textMeasurement';

/**
 * Render-cost guards for the layout pipeline. AutoFontScaler measures every label, value, and
 * timestamp on canvas; that measurement dominated panel render time on low-power hardware. These
 * tests pin two properties: one render performs a bounded number of measurements, and a re-render
 * that changes nothing performs none.
 */
let stub: TextMeasurementStub;

beforeAll(() => {
  stub = installTextMeasurementStub();
});

afterAll(() => {
  stub.restore();
});

const makeOptions = () =>
  createPolystatOptions({
    panelWidth: 800,
    panelHeight: 400,
    globalAutoScaleFonts: true,
    globalShowValueEnabled: true,
    globalShowTimestampEnabled: false,
    processedData: Array.from({ length: 4 }, (_, i) =>
      createPolystatModel({ name: `srv-${i}`, displayName: `srv-${i}`, valueFormatted: '1.00' })
    ),
  });

describe('Polystat render cost', () => {
  beforeEach(() => {
    stub.reset();
  });

  it('bounds the text measurements performed for one render', () => {
    render(<Polystat {...makeOptions()} />);
    // label + value + timestamp sizing, each a bounded search; generous headroom over the count
    expect(stub.getCount()).toBeLessThanOrEqual(60);
  });

  it('performs no additional text measurements when re-rendered with identical props', () => {
    const options = makeOptions();
    const { rerender } = render(<Polystat {...options} />);
    const before = stub.getCount();
    rerender(<Polystat {...options} />);
    expect(stub.getCount()).toBe(before);
  });

  it('measures text again when the panel is resized', () => {
    const options = makeOptions();
    const { rerender } = render(<Polystat {...options} />);
    const before = stub.getCount();
    rerender(<Polystat {...options} panelWidth={300} />);
    expect(stub.getCount()).toBeGreaterThan(before);
  });
});
