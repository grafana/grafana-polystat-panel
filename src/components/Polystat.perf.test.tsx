import React from 'react';
import { act, render } from '@testing-library/react';
import { textUtil } from '@grafana/data';

import { Polystat } from './Polystat';
import { createPolystatModel, createPolystatOptions } from '../test-utils/factory';
import { installTextMeasurementStub, TextMeasurementStub } from '../test-utils/textMeasurement';

/**
 * Render-cost guards for the layout pipeline. AutoFontScaler measures every label, value, and
 * timestamp on canvas; that measurement dominated panel render time on low-power hardware. These
 * tests pin four properties: one render performs a bounded number of measurements, a re-render
 * that changes nothing performs none, and a composite's value/timestamp pair is formatted once
 * per render pass and once per animation tick instead of twice.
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

// one composite with value and timestamp animation enabled: both text paths format the same pair
const makeCompositeOptions = () =>
  createPolystatOptions({
    globalShowTimestampEnabled: true,
    processedData: [
      createPolystatModel({
        name: 'composite-a',
        displayName: 'composite-a',
        isComposite: true,
        showValue: true,
        displayMode: 'all',
        members: [
          createPolystatModel({
            name: 'member-a',
            displayName: 'member-a',
            valueFormatted: '10.00',
            timestampFormatted: '10:00:00',
          }),
        ],
      }),
    ],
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

  it('sanitizes the composite value and timestamp pair once per render', () => {
    const options = makeCompositeOptions();
    const { rerender } = render(<Polystat {...options} />);
    // the first render settles animation state; count one settled render pass
    const sanitizeSpy = jest.spyOn(textUtil, 'sanitize');
    try {
      rerender(<Polystat {...options} />);
      // value and timestamp text come from the same formatted member pair
      expect(sanitizeSpy).toHaveBeenCalledTimes(1);
    } finally {
      sanitizeSpy.mockRestore();
    }
  });

  it('sanitizes the composite value and timestamp pair once per animation tick', () => {
    jest.useFakeTimers();
    try {
      render(<Polystat {...makeCompositeOptions()} />);
      const sanitizeSpy = jest.spyOn(textUtil, 'sanitize');
      try {
        act(() => {
          // compositeConfig.animationSpeed defaults to 5000ms; one tick fires
          jest.advanceTimersByTime(5000);
        });
        expect(sanitizeSpy).toHaveBeenCalledTimes(1);
      } finally {
        sanitizeSpy.mockRestore();
      }
    } finally {
      jest.useRealTimers();
    }
  });
});
