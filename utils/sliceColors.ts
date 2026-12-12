// One color per pad/slice, shared by the pad grid and the waveform editor so
// pad N and waveform region N visibly belong together.
export const SLICE_COLORS = [
  '#ff5a3c',
  '#ffa62b',
  '#ffe14d',
  '#7ddc4a',
  '#2ed3c6',
  '#4a9dff',
  '#a46bff',
  '#ff5fb8',
]

export function sliceColor(index: number) {
  return SLICE_COLORS[index % SLICE_COLORS.length]
}
