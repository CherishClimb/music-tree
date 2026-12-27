import type { CSSProperties } from 'react'
export type Point = { x: number; y: number }
export type SandMoment = { from: Point; to: Point; color: string }
export type LeafMoment = { id: string; state: 'bud' | 'opening' | 'glowing' | 'complete'; anchor: Point; blade: Point; color: string; light: string }

/** A brief wisp of grains, never a drawn flight path. Only one bud unfolds at a time. */
export function GrowthMagic({ sand, moments }: { sand: SandMoment | null; moments: LeafMoment[] }) {
  return <svg className="growth-overlay" viewBox="0 0 400 460" aria-hidden="true">
    {sand && <g className="growth-sand" fill={sand.color}>
      {Array.from({ length: 14 }, (_, index) => {
        const spread = ((index * 7) % 13) - 6
        return <circle key={index} r={index % 4 === 0 ? 1.65 : .85} style={{
          '--sand-from-x': `${sand.from.x + spread}px`, '--sand-from-y': `${sand.from.y + spread * .6}px`,
          '--sand-near-x': `${sand.to.x + spread * .3}px`, '--sand-near-y': `${sand.to.y - 5 + spread * .2}px`,
          '--sand-to-x': `${sand.to.x}px`, '--sand-to-y': `${sand.to.y}px`,
          animationDelay: `-${index * 4}ms`,
        } as CSSProperties} />
      })}
    </g>}
    {moments.filter(moment => moment.state !== 'complete').map(moment => <g key={moment.id} data-growth-leaf={moment.id} data-moment={moment.state}>
      {(moment.state === 'bud' || moment.state === 'opening') && <g transform={`translate(${moment.anchor.x} ${moment.anchor.y})`}>
        <g className={`growth-bud ${moment.state === 'opening' ? 'growth-bud-opening' : ''}`}>
          <ellipse rx="7" ry="10" fill={moment.light} opacity=".25" />
          <path d="M0 2 C-6 -1 -5 -8 -1 -11 C4 -7 5 -2 0 2Z" fill={moment.color} opacity=".85" />
          <path d="M0 1 Q-2 -4 -1 -8" fill="none" stroke={moment.light} strokeWidth=".8" />
        </g>
      </g>}
      {moment.state === 'glowing' && <g transform={`translate(${moment.blade.x} ${moment.blade.y})`} className="growth-leaf-magic">
        <ellipse rx="12" ry="19" fill={moment.light} className="growth-leaf-halo" />
        {[-1, 1].map((side, index) => <g key={side} transform={`translate(${side * 12} ${index ? 5 : -16})`}>
          <path className="growth-leaf-glint" style={{ animationDelay: `${index * .45}s` }} d="M0 -3 Q.5 -.5 3 0 Q.5 .5 0 3 Q-.5 .5 -3 0 Q-.5 -.5 0 -3Z" fill={moment.light} />
        </g>)}
      </g>}
    </g>)}
  </svg>
}
