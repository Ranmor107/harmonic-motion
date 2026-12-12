import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useStudio } from '../state/store'
import { loadSavedState, savePreferences, saveSessions, type SavedPreferences } from '../state/persistence'
import { PlaybackClock, type PlaybackState } from '../playback/clock'
import { PlaybackController } from '../playback/controller'
import { ToneAudioEngine, audioNow, DEFAULT_VOLUME } from '../audio/ToneAudioEngine'
import { parseMidi, MIDI_LIMITS } from '../midi/parser'
import { Scene } from '../render/Scene'
import { StaticCamera } from '../visual/camera/staticCamera'
import { Icon } from './Icons'
import { upperBound } from '../utils/math'
import { branding } from '../branding/config'
import { ScoreTimeline } from './ScoreTimeline'
import { ScoreLibrary } from './ScoreLibrary'
import { StagePicker } from './StagePicker'
import { resolveStreamPreset } from '../visual/presets/inkStream'
import { isBuiltinSessionId, loadBuiltinScores } from '../demo/library'
import { timeLabel } from './timeLabel'

const pitchLabel = (midi: number) => `${['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][midi % 12]}${Math.floor(midi / 12) - 1}`

function setEffectsEnabled(enabled: boolean) {
  const { preset, setPreset } = useStudio.getState()
  const { effects } = preset
  setPreset({ ...preset, effects: {
    ...effects, hit: { ...effects.hit, enabled },
    trail: { ...effects.trail, enabled }, particles: { ...effects.particles, enabled },
  } })
}

export function App({ persistenceEnabled = true }: { persistenceEnabled?: boolean }) {
  const {
    compiled, preset, viewMode, visibilityMode, streamStyleId, inkMode, sessions, activeSessionId,
    addScores, restoreSessions, selectSession, removeSession, regenerate, setViewMode, setVisibilityMode, setStreamStyleId, setInkMode,
  } = useStudio()
  const { score, world, plan } = compiled
  const builtin = isBuiltinSessionId(activeSessionId)
  const [error, setError] = useState('')
  const [{ controller, audio }] = useState(() => {
    const clock = new PlaybackClock(0, audioNow)
    const audio = new ToneAudioEngine(clock)
    return { controller: new PlaybackController(clock, audio, cause => {
      setError(`Audio paused: ${cause instanceof Error ? cause.message : String(cause)}. Check your audio settings and press Play to retry.`)
    }), audio }
  })
  const [playback, setPlayback] = useState<PlaybackState>({ status: 'stopped', time: 0, duration: score.duration })
  const snapshot = useRef(playback)
  const input = useRef<HTMLInputElement>(null)
  const studio = useRef<HTMLElement>(null)
  const drawerTrigger = useRef<HTMLButtonElement>(null)
  const drawerClose = useRef<HTMLButtonElement>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [starting, setStarting] = useState(false)
  const [volume, setVolume] = useState(DEFAULT_VOLUME)
  const [muted, setMuted] = useState(false)
  const [readReady, setReadReady] = useState(false)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [storageReady, setStorageReady] = useState(false)
  const [recoveryWarning, setRecoveryWarning] = useState('')
  const restorePosition = useRef<number | null>(null)
  const lastSavedPosition = useRef(0)
  const [entered, setEntered] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const libraryTrigger = useRef<HTMLButtonElement>(null)
  const [fitRequest, setFitRequest] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const [followViews, setFollowViews] = useState({ constellation: false, stream: true, ensemble: false })
  const [melodyTracks, setMelodyTracks] = useState<Record<string, string>>({})
  const importRevision = useRef(0)
  const noteById = useMemo(() => new Map(score.notes.map(note => [note.id, note])), [score])
  const focusTrackIndex = score.tracks.findIndex(track => track.id === melodyTracks[activeSessionId] && track.notes.length > 0)
  const focusTrack = score.tracks[focusTrackIndex]
  const focusTrackId = focusTrack?.id
  const follow = followViews[viewMode]
  const effectivePreset = useMemo(() => resolveStreamPreset(preset, viewMode, streamStyleId, inkMode), [preset, viewMode, streamStyleId, inkMode])
  const ink = effectivePreset.streamStyle === 'ink'
  const setFollow = useCallback((value: boolean) => {
    setFollowViews(current => ({ ...current, [viewMode]: value }))
  }, [viewMode])
  const stopFollowing = useCallback(() => setFollow(false), [setFollow])
  const storageFailed = useCallback((cause?: unknown) => {
    setStorageReady(false)
    const message = `本机存储暂时不可用${cause instanceof Error ? `：${cause.message}` : '。'} 原保存数据已保留；本次改动仅在内存中。关闭其他占用此站点的窗口后，可刷新重试。`
    setRecoveryWarning(message)
    setError(message)
  }, [])
  const currentPreferences = useCallback((): SavedPreferences => ({
    version: 1, activeSessionId, position: controller.clock.getState().time,
    viewMode, visibilityMode, streamStyleId, inkMode, effectsEnabled: preset.effects.hit.enabled,
    volume, muted, followViews, melodyTracks,
  }), [activeSessionId, controller, viewMode, visibilityMode, streamStyleId, inkMode, preset.effects.hit.enabled, volume, muted, followViews, melodyTracks])
  const persistNow = useCallback(() => {
    if (!persistenceEnabled || !storageReady) return
    const preferences = currentPreferences()
    lastSavedPosition.current = preferences.position
    void savePreferences(preferences).catch(storageFailed)
  }, [persistenceEnabled, storageReady, currentPreferences, storageFailed])

  useEffect(() => {
    document.title = `${branding.name} — ${branding.descriptor}`
  }, [])

  useEffect(() => {
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === studio.current)
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])

  useEffect(() => {
    if (!persistenceEnabled) { setStorageReady(false); setReadReady(true); return }
    let active = true
    void Promise.allSettled([loadSavedState(), loadBuiltinScores()]).then(([savedResult, builtinResult]) => {
      if (!active) return
      if (builtinResult.status === 'rejected') setError('内置曲目加载失败。已保存曲目仍可使用，请刷新重试。')
      if (savedResult.status === 'rejected') storageFailed()
      const { sessions: saved, preferences } = savedResult.status === 'fulfilled' ? savedResult.value : { sessions: [], preferences: null }
      const restored = restoreSessions(saved, preferences?.activeSessionId ?? 'score-0', builtinResult.status === 'fulfilled' ? builtinResult.value : [])
      if (restored.rejected) {
        const message = `${restored.rejected} 条本机记录无法恢复。原数据已保留；本次曲库与设置改动仅在内存中，关闭页面后不会保存。`
        setRecoveryWarning(message)
        setError(message)
      }
      if (preferences) {
        setViewMode(preferences.viewMode)
        setStreamStyleId(preferences.streamStyleId ?? 'original')
        setInkMode(preferences.inkMode ?? 'drops')
        setVisibilityMode(preferences.visibilityMode)
        setEffectsEnabled(preferences.effectsEnabled)
        setVolume(preferences.volume)
        audio.setVolume(preferences.volume)
        setMuted(preferences.muted)
        audio.setMuted(preferences.muted)
        setFollowViews(preferences.followViews)
        const savedTracks = preferences.melodyTracks
        if (savedTracks && typeof savedTracks === 'object' && !Array.isArray(savedTracks)) {
          const library = useStudio.getState().sessions
          setMelodyTracks(Object.fromEntries(Object.entries(savedTracks).filter(([id, trackId]) =>
            typeof trackId === 'string' && library.some(session => session.id === id &&
              session.compiled.score.tracks.some(track => track.id === trackId && track.notes.length > 0)))))
        }
        if (useStudio.getState().activeSessionId === preferences.activeSessionId) restorePosition.current = preferences.position
        setEntered(true)
      } else if (restored.restored) setEntered(true)
      setStorageReady(savedResult.status === 'fulfilled' && restored.rejected === 0)
    }).catch(() => { if (active) storageFailed() }).finally(() => { if (active) setReadReady(true) })
    return () => { active = false }
  }, [persistenceEnabled, audio, restoreSessions, setViewMode, setVisibilityMode, storageFailed, setStreamStyleId, setInkMode])

  useEffect(() => {
    if (!readReady) return
    let active = true
    setReady(false)
    setLoadError('')
    void controller.load(score).then(() => {
      if (!active) return
      if (restorePosition.current !== null) {
        const position = restorePosition.current >= score.duration ? 0 : Math.max(0, restorePosition.current)
        controller.seek(position)
        restorePosition.current = null
      }
      snapshot.current = controller.clock.getState()
      setPlayback(snapshot.current)
      setReady(true)
    }).catch(cause => { if (active) setLoadError(`声音加载失败：${cause instanceof Error ? cause.message : String(cause)}`) })
    return () => { active = false }
  }, [controller, score, readReady, loadAttempt])

  useEffect(() => {
    if (!persistenceEnabled || !ready || !storageReady) return
    void saveSessions(sessions.filter(session => session.id !== 'score-0').map(session => ({
      id: session.id, filename: session.filename, seed: session.seed, score: session.compiled.score,
    }))).catch(storageFailed)
  }, [persistenceEnabled, ready, storageReady, sessions, storageFailed])

  useEffect(() => {
    if (!persistenceEnabled || !ready || !storageReady) return
    persistNow()
    const savePosition = () => {
      if (Math.abs(currentPreferences().position - lastSavedPosition.current) >= 1) persistNow()
    }
    const timer = setInterval(savePosition, 3000)
    window.addEventListener('pagehide', persistNow)
    return () => { clearInterval(timer); window.removeEventListener('pagehide', persistNow) }
  }, [persistenceEnabled, ready, storageReady, currentPreferences, persistNow])

  useEffect(() => {
    let frame: number
    let lastPaint = 0
    const tick = (timestamp: number) => {
      snapshot.current = controller.clock.getState()
      if (timestamp - lastPaint > 32) {
        const next = snapshot.current
        setPlayback(prev => prev.time === next.time && prev.status === next.status && prev.duration === next.duration ? prev : next)
        lastPaint = timestamp
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(frame); controller.dispose() }
  }, [controller])

  useEffect(() => {
    if (!drawerOpen) return
    drawerClose.current?.closest('aside')?.scrollTo(0, 0)
    drawerClose.current?.focus({ preventScroll: true })
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setDrawerOpen(false); (libraryOpen ? libraryTrigger : drawerTrigger).current?.focus() }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [drawerOpen, libraryOpen])

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (media.matches) setEffectsEnabled(false)
  }, [])

  const stopForSwitch = () => {
    controller.stop()
    snapshot.current = controller.clock.getState()
    setPlayback(snapshot.current)
  }
  const switchScore = (id: string) => {
    if (id === activeSessionId) return
    stopForSwitch()
    selectSession(id)
    setEntered(true)
    setError('')
  }
  const deleteScore = (id: string) => {
    if (id === activeSessionId) stopForSwitch()
    removeSession(id)
    setMelodyTracks(current => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }
  const togglePlayback = useCallback(async () => {
    setError('')
    if (controller.clock.getState().status === 'playing') { controller.pause(); persistNow(); return }
    setStarting(true)
    try { await controller.play(); setEntered(true) } catch { setError('Audio could not start. Check your browser audio settings and press Play again.') }
    finally { setStarting(false) }
  }, [controller, persistNow])

  const seekTo = useCallback((time: number) => {
    let succeeded = true
    try { controller.seek(time) } catch { succeeded = false }
    snapshot.current = controller.clock.getState()
    setPlayback(snapshot.current)
    persistNow()
    return succeeded
  }, [controller, persistNow])

  const seekBy = useCallback((seconds: number) => {
    seekTo(controller.clock.getCurrentTime() + seconds)
  }, [controller, seekTo])

  const replayRecent = useCallback(() => {
    const state = controller.clock.getState()
    if (!seekTo(Math.max(0, state.time - 10))) return
    if (state.status !== 'playing') void togglePlayback()
  }, [controller, seekTo, togglePlayback])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await studio.current?.requestFullscreen()
    } catch { setError('Fullscreen is unavailable in this browser. You can still use the windowed view.') }
  }, [])

  useEffect(() => {
    if (!ready) return
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || busy || starting) return
      if (event.key === 'Escape' && fullscreen) {
        event.preventDefault()
        void document.exitFullscreen()
        return
      }
      const target = event.target
      if (target instanceof Element && (target.closest('button, a, input, select, textarea, [role="button"]') ||
        (target instanceof HTMLElement && target.isContentEditable))) return
      if (!['Space', 'ArrowLeft', 'ArrowRight', 'KeyR', 'KeyF'].includes(event.code)) return
      event.preventDefault()
      if (event.repeat) return
      if (event.code === 'Space') void togglePlayback()
      else if (event.code === 'ArrowLeft') seekBy(-5)
      else if (event.code === 'ArrowRight') seekBy(5)
      else if (event.code === 'KeyR') replayRecent()
      else void toggleFullscreen()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [ready, busy, starting, fullscreen, togglePlayback, seekBy, replayRecent, toggleFullscreen])

  const onLoad = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    const revision = ++importRevision.current
    setBusy(true)
    setError('')
    const imported = []
    const failures: string[] = []
    for (const file of files) {
      try {
        if (file.size > MIDI_LIMITS.bytes) throw new Error('Choose a MIDI file smaller than 10 MB.')
        imported.push({ score: parseMidi(await file.arrayBuffer(), file.name), filename: file.name })
      } catch (cause) { failures.push(`${file.name}: ${cause instanceof Error ? cause.message : 'Could not read this file.'}`) }
    }
    if (revision !== importRevision.current) return
    try {
      if (imported.length) { stopForSwitch(); addScores(imported); setEntered(true) }
      setError(failures.join(' · '))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not prepare this score.') }
    finally { setBusy(false) }
  }

  const toggleMute = () => {
    if (muted || volume === 0) {
      const restored = volume || DEFAULT_VOLUME
      setVolume(restored)
      audio.setVolume(restored)
      setMuted(false)
      audio.setMuted(false)
    } else {
      setMuted(true)
      audio.setMuted(true)
    }
  }
  const fit = () => {
    setFollow(viewMode === 'stream')
    setFitRequest(value => value + 1)
  }
  const eventIndex = upperBound(plan.events, playback.time, event => event.time) - 1
  const current = plan.events[eventIndex]
  const noteIds = current ? current.type === 'chord-hit' ? current.noteIds : [current.noteId] : []
  const pitches = noteIds.map(id => noteById.get(id)).filter(note => note !== undefined)
  const sounding = pitches.filter(note => playback.time < note.startTime + note.duration)
  const playing = playback.status === 'playing'
  const tempo = useMemo(() => {
    const values = score.metadata.tempoMap?.map(entry => Math.round(entry.bpm))
    if (!values?.length) return score.bpm ? Math.round(score.bpm) : null
    const low = Math.min(...values)
    const high = Math.max(...values)
    return low === high ? low : `${low}–${high}`
  }, [score])
  const sessionIndex = sessions.findIndex(session => session.id === activeSessionId)
  const firstVisit = !entered && !playing && playback.time === 0 && activeSessionId === 'score-0'
  const togglePanel = (library: boolean) => {
    setDrawerOpen(!drawerOpen || libraryOpen !== library)
    setLibraryOpen(library)
  }
  const effectivelyMuted = muted || volume === 0

  if (!ready) return <main className="studio restoring"><section>
    <p role={loadError ? 'alert' : 'status'}>{loadError || (readReady ? 'Preparing audio…' : 'Restoring your local library…')}</p>
    {loadError && <><p>播放尚未开始，曲库数据不会被删除。检查音频设置后可重试。</p><button onClick={() => { setError(''); setLoadAttempt(attempt => attempt + 1) }}>重试加载声音</button></>}
  </section></main>

  return <main ref={studio} className="studio" data-appearance={ink ? 'ink' : 'original'}>
    <header className="topbar">
      <a className="brand" href="./" aria-label={`${branding.name} home`}>
        <svg className="brand-motif" viewBox="0 0 62 36" aria-hidden="true">
          <path d="M1 12h60M1 20h60M1 28h60" />
          <path className="motif-slur" d="M8 22Q29 -3 53 13" />
          <ellipse cx="12" cy="24" rx="4.5" ry="3" transform="rotate(-24 12 24)" />
          <ellipse cx="48" cy="16" rx="4.5" ry="3" transform="rotate(-24 48 16)" />
          <path className="motif-stem" d="M16 23V7M52 15V3" />
        </svg>
        <span>{branding.name}</span>
      </a>
      <StagePicker viewMode={viewMode} ink={ink} onSelect={id => {
        if (id === 'ink' || id === 'stream') {
          setStreamStyleId(id === 'ink' ? 'ink' : 'original')
          setViewMode('stream')
        } else setViewMode(id)
      }} />
      <div className="panel-actions">
        <button ref={libraryTrigger} aria-controls="controls-drawer" aria-expanded={drawerOpen && libraryOpen} onClick={() => togglePanel(true)}><Icon name="library" />曲库</button>
        <button ref={drawerTrigger} aria-controls="controls-drawer" aria-expanded={drawerOpen && !libraryOpen} onClick={() => togglePanel(false)}><Icon name="settings" />设置</button>
      </div>
    </header>

    <section className="world-stage" aria-label="Music world" tabIndex={0} onPointerDown={event => {
      if (event.target instanceof Element && !event.target.closest('button, a, input, select, textarea')) event.currentTarget.focus({ preventScroll: true })
    }}>
      <Scene score={score} world={world} plan={plan} preset={effectivePreset} playback={snapshot} cameraController={StaticCamera} viewMode={viewMode} visibilityMode={visibilityMode} focusTrackId={focusTrackId} fitRequest={fitRequest} follow={follow} onNavigate={stopFollowing} />
      <div className="score-card">
        <p className="eyebrow"><i className={playing ? 'playing' : ''} />{playing ? '演奏中' : playback.status === 'ended' ? '曲终' : playback.status === 'paused' ? '已暂停' : '待播放'} · {builtin ? '内置经典' : score.metadata.source === 'demo' ? '原创小品' : '本机乐谱'} / {String(sessionIndex + 1).padStart(2, '0')}</p>
        <h1 title={score.metadata.title}>{score.metadata.title}</h1>
        <p className="details">{score.tracks.length} 轨 · {score.notes.length} 音符 · {score.chords.length} 和弦{tempo ? ` · ${tempo} BPM` : ''}</p>
      </div>
      <button className="expand" title={fullscreen ? '退出全屏' : '全屏观看 (F)'} aria-label="Fullscreen" aria-pressed={fullscreen} onClick={() => void toggleFullscreen()}><Icon name="fullscreen" /></button>
      {ink && <>
        <div className="ink-colophon" aria-hidden="true"><span>声<br />墨</span><p>音乐成迹 · 留白有声</p></div>
        {playback.time === 0 && <p className="ink-start">点击播放，让声音落在纸上。</p>}
        <div className="ink-view-selector">
          <div role="group" aria-label="水墨观看方式">
            <button aria-pressed={inkMode === 'drops'} onClick={() => setInkMode('drops')}>宣纸落墨</button>
            <span aria-hidden="true">/</span>
            <button aria-pressed={inkMode === 'veins'} onClick={() => setInkMode('veins')}>墨脉</button>
          </div>
          <p>{inkMode === 'drops' ? '听见起音，看见晕染与余韵。' : '以浓淡笔性，观看旋律与声部相和。'}</p>
        </div>
      </>}
      <div className="live-reading" aria-label="Current music">
        {focusTrack && <span className="focus-reading" title={focusTrack.name}>主线 · {String(focusTrackIndex + 1).padStart(2, '0')} {focusTrack.name || `Track ${focusTrackIndex + 1}`}</span>}
        <span className={`pitch-reading ${sounding.length ? 'sounding' : ''}`}>{pitches.length ? pitches.map(note => pitchLabel(note.midi)).join(' · ') : '—'}</span>
      </div>
      {!ink && <div className="legend">
        <span><i />{viewMode === 'constellation' ? (focusTrack ? '主线与和弦' : '和弦与起音') : '主旋律'}</span>
        <span><i />{viewMode === 'constellation' ? '音符' : '伴奏'}</span>
        {viewMode !== 'ensemble' && <span><i />领奏</span>}
      </div>}
      {!ink && <span className="navigation-hint">{firstVisit ? '按空格试听，或导入自己的 MIDI' : '滚轮缩放 · 拖动探索'}</span>}
    </section>

    <aside id="controls-drawer" className={`controls-drawer ${drawerOpen ? 'is-open' : ''}`} aria-label="View and library" aria-hidden={!drawerOpen} inert={!drawerOpen}>
      <div className="drawer-heading"><span>{libraryOpen ? '本机曲库' : '舞台设置'}</span><button ref={drawerClose} aria-label="Close controls" onClick={() => { setDrawerOpen(false); (libraryOpen ? libraryTrigger : drawerTrigger).current?.focus() }}>×</button></div>
      {drawerOpen && (libraryOpen ? <ScoreLibrary sessions={sessions} activeSessionId={activeSessionId} busy={busy || starting}
        recoveryWarning={recoveryWarning} onImport={() => input.current?.click()} onRemove={deleteScore}
        onSelect={id => { switchScore(id); setDrawerOpen(false); libraryTrigger.current?.focus() }} /> : <>
      <section className="control-section"><h2>主线</h2>
        <label className="part-label" htmlFor="melody-track">想跟随哪个声部？</label>
        <select id="melody-track" className="part-select" value={focusTrackId ?? ''} onChange={event => setMelodyTracks(current => {
          const next = { ...current }
          if (event.target.value) next[activeSessionId] = event.target.value
          else delete next[activeSessionId]
          return next
        })}>
          <option value="">自动选择主线</option>
          {score.tracks.map((track, index) => track.notes.length > 0 && <option key={track.id} value={track.id}>{String(index + 1).padStart(2, '0')} · {track.name || `Track ${index + 1}`}</option>)}
        </select>
        <p className="control-note">{ink ? '所选轨道以浓墨呈现，其余声部仍然可见、可听。' : '突出所选轨道，其余声部仍然可见、可听。'}</p>
      </section>
      {viewMode === 'constellation' && <section className="control-section"><h2>显示范围</h2><div className="segmented">
        {(['overview', 'focus', 'path'] as const).map(mode => <button key={mode} aria-pressed={visibilityMode === mode} onClick={() => setVisibilityMode(mode)}>{mode === 'path' ? '当前路径' : mode === 'focus' ? '聚焦' : '全景'}</button>)}
      </div></section>}
      <section className="control-section"><h2>观看</h2><div className="camera-actions">
        {!ink && <><button onClick={fit}><Icon name="fit" />适应画面</button>
        <button onClick={() => { setFollow(false); setFitRequest(value => value + 1) }}>重置</button></>}
        <button onClick={() => void toggleFullscreen()} aria-pressed={fullscreen} aria-keyshortcuts="F"><Icon name="fullscreen" />{fullscreen ? '退出全屏' : '全屏观看'}</button>
      </div>{!ink && viewMode !== 'ensemble' && <button className="setting-toggle" onClick={() => { setFollow(!follow); if (!follow) setFitRequest(value => value + 1) }} aria-pressed={follow}>跟随领奏 <span>{follow ? '开' : '关'}</span></button>}
      <p className="control-note">空格 播放/暂停 · ←/→ 跳转 5 秒 · R 重听 10 秒 · F 全屏 · Esc 退出</p></section>
      <section className="control-section"><h2>{ink ? '笔墨' : '视觉'}</h2><button className="setting-toggle" onClick={() => setEffectsEnabled(!preset.effects.hit.enabled)} aria-pressed={preset.effects.hit.enabled}>{ink ? '墨晕与共鸣' : '起音与拖尾'} <span>{preset.effects.hit.enabled ? '开' : '关'}</span></button>{viewMode === 'constellation' && <button className="quiet-action" onClick={regenerate} disabled={busy}><Icon name="regenerate" />重新生成星图</button>}</section>
      <section className="control-section"><h2>声音</h2><label className="volume-label" htmlFor="master-volume">音量 <span>{Math.round(volume * 100)}%</span></label><input id="master-volume" className="volume-range" type="range" min="0" max="100" value={Math.round(volume * 100)} aria-valuetext={`${Math.round(volume * 100)} percent`} onChange={event => {
        const next = Number(event.target.value) / 100
        setVolume(next)
        audio.setVolume(next)
        if (muted) { setMuted(false); audio.setMuted(false) }
      }} /></section>
      </>)}
    </aside>

    <footer className="transport">
      <div className="transport-primary">
        <button className="track-step" aria-label="Previous score" disabled={sessionIndex <= 0 || busy || starting} onClick={() => switchScore(sessions[sessionIndex - 1]!.id)}><Icon name="previous" /></button>
        <button className="play-button" onClick={() => void togglePlayback()} disabled={busy || starting} aria-label={playing ? 'Pause' : 'Play'} aria-keyshortcuts="Space"><Icon name={playing ? 'pause' : 'play'} /></button>
        <button className="track-step" aria-label="Next score" disabled={sessionIndex >= sessions.length - 1 || busy || starting} onClick={() => switchScore(sessions[sessionIndex + 1]!.id)}><Icon name="next" /></button>
        <span className="time current-time">{timeLabel(playback.time)}</span>
        <ScoreTimeline score={score} time={playback.time} seekBy={seekBy} seekTo={seekTo} />
        <span className="time total-time">{timeLabel(score.duration)}</span>
        <button className="replay-button" aria-label="Replay last 10 seconds" title="重听最近 10 秒 (R)" aria-keyshortcuts="R" onClick={replayRecent} disabled={busy || starting || score.duration === 0}><Icon name="replay" /></button>
        <button className="restart-button" title="从头播放" aria-label="Restart" onClick={() => { setError(''); void controller.restart().catch(() => setError('Audio could not start. Press Play to try again.')) }} disabled={busy || starting}><Icon name="restart" /></button>
        <button className="mute-button" aria-label={effectivelyMuted ? 'Unmute audio' : 'Mute audio'} aria-pressed={effectivelyMuted} title={effectivelyMuted ? 'Unmute audio' : 'Mute audio'} onClick={toggleMute}><Icon name={effectivelyMuted ? 'muted' : 'volume'} /></button>
        <button className="import-button" aria-label="导入 MIDI" onClick={() => input.current?.click()} disabled={busy}><Icon name="upload" /><span>{busy ? '读取中…' : '导入 MIDI'}</span></button>
        <input ref={input} type="file" multiple accept=".mid,.midi,audio/midi,audio/x-midi" hidden onChange={event => void onLoad(event)} />
      </div>
      {error && <div className="error-message" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
    </footer>
  </main>
}
