const paths = {
  constellation: 'M4 15 9 5l10 4-4 10L4 15ZM9 5l6 14M2 15a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  stream: 'M2 9Q7 2 12 9T22 9M2 15Q7 8 12 15T22 15',
  ensemble: 'M12 2a10 10 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 2v5m10 5h-5M12 22v-5M2 12h5',
  ink: 'M12 2Q5 11 5 15a7 7 0 0 0 14 0Q19 11 12 2ZM9 15q0 3 3 3',
  library: 'M3 5v14M8 5v14m5-14v14m3-14 5 14',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  previous: 'M5 5v14M19 5 8 12l11 7Z',
  next: 'M19 5v14M5 5l11 7-11 7Z',
  play: 'm8 5 11 7-11 7Z',
  pause: 'M8 5v14M16 5v14',
  restart: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  replay: 'M4 10a8 8 0 1 1 2 7M4 5v5h5M12 8v5l3 2',
  fullscreen: 'M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',
  regenerate: 'M20 7h-5l5-5v5a9 9 0 0 0-15 1M4 17h5l-5 5v-5a9 9 0 0 0 15-1',
  fit: 'M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5',
  volume: 'M3 9h4l5-4v14l-5-4H3V9m12-1c2 2 2 6 0 8m3-11c4 4 4 10 0 14',
  muted: 'M3 9h4l5-4v14l-5-4H3V9m13 1 5 5m0-5-5 5',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill={['play', 'previous', 'next'].includes(name) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
