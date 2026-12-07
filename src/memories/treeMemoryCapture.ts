// MT-E0: one capture = one detached snapshot plus its PNG, from the same read.
//
// No production surface calls this yet (E0 adds no capture control). E1.1 will
// call useTreeMemoryCapture from inside the existing keyed RepositoryProvider
// with a context supplied by trusted entry code.
import { useCallback, useLayoutEffect, useRef } from 'react'
import { useRepository } from '../data/RepositoryProvider'
import { renderTreeSnapshotPng, renderTreeSubjectPngs, throwIfCancelled, TreeSnapshotCancelledError, type SnapshotImageEnvironment } from './snapshotImage'
import {
  assertSnapshotContextEligible, captureTreeSnapshot, TreeSnapshotContextError,
  type CaptureTreeSnapshotOptions, type TreeSnapshot, type TreeSnapshotContext, type TreeSnapshotSource,
} from './treeSnapshot'

export type TreeMemoryCapture = {
  readonly snapshot: TreeSnapshot
  readonly png: Blob
  /** Only for a `subject` capture: the same picture with the winter-only companions. */
  readonly winterPng?: Blob
}

export type CaptureTreeMemoryOptions = CaptureTreeSnapshotOptions & {
  signal?: AbortSignal
  /** Checked just before delivery with the context's binding key. */
  isCurrent?: (contextKey: string) => boolean
  imageEnvironment?: Partial<SnapshotImageEnvironment>
  /** Capture the tree on a transparent ground instead of the whole winter scene. */
  subject?: boolean
}

/**
 * Checks eligibility before any source read, reads the scene synchronously
 * into a detached snapshot, renders that same snapshot to a PNG and returns
 * both together, frozen, only after every step succeeded and the context is
 * still current. Late, cancelled or failed captures deliver nothing.
 */
export async function captureTreeMemory(context: TreeSnapshotContext, source: TreeSnapshotSource, options: CaptureTreeMemoryOptions = {}): Promise<TreeMemoryCapture> {
  const contextKey = assertSnapshotContextEligible(context)
  throwIfCancelled(options.signal)
  const snapshot = captureTreeSnapshot(context, source, { now: options.now, timeZone: options.timeZone })
  const imageOptions = { signal: options.signal, environment: options.imageEnvironment }
  const picture = options.subject
    ? await renderTreeSubjectPngs(snapshot, imageOptions).then(({ plain, winter }) => ({ png: plain, winterPng: winter }))
    : { png: await renderTreeSnapshotPng(snapshot, imageOptions) }
  throwIfCancelled(options.signal)
  if (options.isCurrent && !options.isCurrent(contextKey)) throw new TreeSnapshotCancelledError()
  return Object.freeze({ snapshot, ...picture })
}

type Binding = { readonly source: TreeSnapshotSource; readonly context: TreeSnapshotContext; readonly key: string; active: boolean; readonly controllers: Set<AbortController> }

const eligibleKey = (context: TreeSnapshotContext) => {
  try { return assertSnapshotContextEligible(context) } catch (error) {
    if (error instanceof TreeSnapshotContextError) return null
    throw error
  }
}
// Rebuilt from the key, so the binding never holds a caller-mutable object.
const contextFromKey = (key: string): TreeSnapshotContext => key === 'guest'
  ? { kind: 'guest', status: 'ready' }
  : { kind: 'account', userId: key.slice('account:'.length), status: 'ready' }

/**
 * Binds captures to the mounted RepositoryProvider instance and the trusted,
 * already resolved context. Logout, an account or mode switch, a blocking
 * transition (which unmounts the provider's subtree), the context becoming
 * ineligible, or unmount cancels every capture in flight; delivery is checked
 * once more against the same binding. Rendering reads nothing; the source is
 * read only inside capture().
 */
export function useTreeMemoryCapture(context: TreeSnapshotContext, options: Omit<CaptureTreeMemoryOptions, 'signal' | 'isCurrent'> = {}) {
  const repository = useRepository()
  const key = eligibleKey(context)
  const binding = useRef<Binding | null>(null)
  const settings = useRef(options)
  useLayoutEffect(() => { settings.current = options })
  useLayoutEffect(() => {
    if (key === null) { binding.current = null; return }
    const current: Binding = { source: repository, context: contextFromKey(key), key, active: true, controllers: new Set() }
    binding.current = current
    return () => {
      current.active = false
      // Each capture removes its own controller when it settles.
      for (const controller of current.controllers) controller.abort()
      if (binding.current === current) binding.current = null
    }
  }, [repository, key])

  return useCallback(async (): Promise<TreeMemoryCapture> => {
    const origin = binding.current
    if (!origin || !origin.active) throw new TreeSnapshotContextError('This Music Tree cannot be captured now.')
    const controller = new AbortController()
    origin.controllers.add(controller)
    try {
      return await captureTreeMemory(origin.context, origin.source, {
        ...settings.current,
        signal: controller.signal,
        isCurrent: (contextKey) => origin.active && binding.current === origin && contextKey === origin.key,
      })
    } finally {
      origin.controllers.delete(controller)
    }
  }, [])
}
