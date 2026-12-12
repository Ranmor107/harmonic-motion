import type { NoteEvent } from '../domain/score'

// Onset density weighted by attack velocity, independent of the audio output.
export function scoreProfile(notes: Pick<NoteEvent, 'velocity' | 'startTime'>[], duration: number) {
  const bins = new Float32Array(160)
  if (duration <= 0) return bins
  for (const note of notes) {
    const index = Math.min(bins.length - 1, Math.floor(note.startTime / duration * bins.length))
    bins[index] = bins[index]! + note.velocity
  }
  const peak = Math.max(...bins)
  return peak ? bins.map(value => Math.sqrt(value / peak)) : bins
}
