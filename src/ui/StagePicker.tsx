import type { ViewMode } from '../domain/visual'
import { Icon } from './Icons'

const stages = [
  ['constellation', '星图'], ['stream', '流光'], ['ensemble', '合奏'], ['ink', '水墨'],
] as const

export function StagePicker({ viewMode, ink, onSelect }: {
  viewMode: ViewMode; ink: boolean; onSelect: (id: ViewMode | 'ink') => void
}) {
  const active = ink ? 'ink' : viewMode
  return <div className="stages" role="group" aria-label="选择舞台">
    {stages.map(([id, label]) => <button key={id} aria-pressed={active === id} onClick={() => onSelect(id)}>
      <Icon name={id} />{label}
    </button>)}
  </div>
}
