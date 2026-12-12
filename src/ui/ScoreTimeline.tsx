import { useMemo } from 'react'
import type { NormalizedScore } from '../domain/score'
import { scoreProfile } from './scoreProfile'

export function ScoreTimeline({ score, time, seekBy, seekTo }: {
  score: NormalizedScore; time: number; seekBy: (delta: number) => void; seekTo: (time: number) => void
}) {
  const progress = score.duration ? time / score.duration * 100 : 0
  const profile = useMemo(() => Array.from(scoreProfile(score.notes, score.duration), (level, i) => {
    const height = 2 + level * 34
    return `M${i * 4 + 2} ${20 - height / 2}v${height}`
  }).join(''), [score])
  return <div className="timeline-wrap">
    <svg viewBox="0 0 640 40" preserveAspectRatio="none" aria-hidden="true">
      <path d={profile} />
      <path d={profile} style={{ clipPath: `inset(0 ${100 - progress}% 0 0)` }} />
    </svg>
    <input className="timeline" type="range" aria-label="Song position" min={0} max={score.duration} step={0.001} value={time} onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); if (!event.repeat) seekBy(event.key === 'ArrowLeft' ? -5 : 5) }
    }} onChange={event => seekTo(Number(event.target.value))} aria-valuetext={`${time.toFixed(2)} seconds of ${score.duration.toFixed(2)}`} />
  </div>
}
