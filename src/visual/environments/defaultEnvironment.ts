import type { EnvironmentConfig } from '../../domain/visual'

export const DefaultEnvironment: EnvironmentConfig = {
  type: 'gradient', top: '#080d21', bottom: '#111d39',
  stars: { enabled: true, count: 1600, seed: 108, color: '#b7c5d7', opacity: 0.48, size: 0.028 },
}
