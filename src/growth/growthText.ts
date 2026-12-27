import { useState } from 'react'
import type { Locale } from '../i18n/messages'
export const growthText = {
  en: { note: 'Discover a new leaf', group: 'Discover your new leaves', skip: 'Show my tree', sound: 'Piano sound', ready: 'New music is waiting in your tree.', done: 'Your new leaves are part of your tree.', memory: 'This device could not remember the reveal. It may appear again after reload.' },
  de: { note: 'Ein neues Blatt entdecken', group: 'Deine neuen Blätter entdecken', skip: 'Meinen Baum zeigen', sound: 'Klavierklang', ready: 'Neue Musik wartet in deinem Baum.', done: 'Deine neuen Blätter gehören jetzt zu deinem Baum.', memory: 'Dieses Gerät konnte sich die Entdeckung nicht merken. Sie kann nach dem Neuladen erneut erscheinen.' },
  zh: { note: '发现一片新叶子', group: '发现你的新叶子', skip: '展示我的音乐树', sound: '钢琴音效', ready: '新的音乐在树上等着你。', done: '新叶子已经成为音乐树的一部分。', memory: '此设备无法记住这次发现，刷新后可能会再次显示。' },
} satisfies Record<Locale, Record<string, string>>
export function useReducedGrowthMotion() {
  const [reduced] = useState(() => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches)
  return reduced
}
