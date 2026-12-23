/** Decorative artwork only: its pixels do not represent fleet or financial data. */
const INSTRUMENT_PIXELS = [
  [10, 80, .1], [26, 80, .2], [42, 80, .34], [58, 80, .14], [74, 80, .4], [90, 80, .22], [106, 80, .5], [122, 80, .3], [138, 80, .38], [154, 80, .2], [170, 80, .12],
  [10, 64, .12], [26, 64, .25], [42, 64, .4], [58, 64, .18], [74, 64, .5], [90, 64, .32], [106, 64, .65], [122, 64, .3], [138, 64, .45], [154, 64, .2],
  [26, 48, .1], [42, 48, .2], [58, 48, .42], [74, 48, .18], [90, 48, .48], [106, 48, .24], [122, 48, .6], [138, 48, .28], [154, 48, .4], [170, 48, .16],
  [58, 32, .16], [74, 32, .27], [90, 32, .12], [106, 32, .35], [122, 32, .2], [138, 32, .48], [154, 32, .22], [170, 32, .35],
  [106, 16, .14], [122, 16, .24], [138, 16, .12], [154, 16, .3], [170, 16, .2],
  [138, 0, .1], [154, 0, .16], [170, 0, .1],
];
export function InstrumentPixels() {
  return <svg className="pilot-instrument-pixels" viewBox="0 0 192 96" aria-hidden="true" focusable="false">
    {INSTRUMENT_PIXELS.map(([x, y, opacity], index) => <rect key={index} x={x} y={y} width="9" height="9" data-accent={index % 3 === 0 ? "secondary" : undefined} opacity={opacity} />)}
  </svg>;
}

