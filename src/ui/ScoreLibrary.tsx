import { BUILTIN_SCORES, isBuiltinSessionId } from '../demo/library'
import type { ScoreSession } from '../state/store'
import { timeLabel } from './timeLabel'

export function ScoreLibrary({ sessions, activeSessionId, busy, recoveryWarning, onImport, onSelect, onRemove }: {
  sessions: ScoreSession[]; activeSessionId: string; busy: boolean; recoveryWarning: string
  onImport: () => void; onSelect: (id: string) => void; onRemove: (id: string) => void
}) {
  const builtin = BUILTIN_SCORES.find(entry => entry.id === activeSessionId)
  return <section className="control-section library"><div className="library-heading"><h2>全部曲目 <span>{sessions.length}</span></h2><button onClick={onImport} disabled={busy}>+ 添一曲</button></div>
    <p className="control-note" role={recoveryWarning ? 'status' : undefined}>{recoveryWarning || '导入的乐谱仅保存在此浏览器，不会上传。'}</p>
    {builtin && <p className="control-note">MIDI: <a href={builtin.sourceUrl} target="_blank" rel="noreferrer">{builtin.credit} / Mutopia</a> · <a href={builtin.license.url} target="_blank" rel="noreferrer">{builtin.license.label}</a></p>}
    {recoveryWarning && <div className="camera-actions"><button onClick={() => window.location.reload()}>刷新重试恢复</button><button onClick={onImport} disabled={busy}>重新导入 MIDI</button></div>}
    <ol>{sessions.map((session, index) => <li key={session.id} className={session.id === activeSessionId ? 'is-current' : ''}>
      <button className="score-select" aria-current={session.id === activeSessionId ? 'true' : undefined} onClick={() => onSelect(session.id)} disabled={busy} title={session.filename}><span className="score-number">{String(index + 1).padStart(2, '0')}</span><span className="score-name">{session.compiled.score.metadata.title}<small>{isBuiltinSessionId(session.id) && '内置 · '}{timeLabel(session.compiled.score.duration)} · {session.compiled.score.tracks.length} 轨</small></span></button>
      {!isBuiltinSessionId(session.id) && session.id !== 'score-0' &&
        <button className="score-remove" aria-label={`移除 ${session.compiled.score.metadata.title}`} onClick={() => onRemove(session.id)} disabled={busy}>×</button>}
    </li>)}</ol>
  </section>
}
