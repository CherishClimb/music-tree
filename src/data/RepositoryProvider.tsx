import { createContext, useContext, useState, type ReactNode } from 'react'
import { createLocalRepository, type LocalRepository } from './localRepository'
import type { StorageLike } from '../storage/scopedStorage'

const RepositoryContext = createContext<LocalRepository | null>(null)

type RepositoryProviderProps = { children: ReactNode } & (
  | { storage: StorageLike; repository?: never }
  // Tests, and the memory-only tutorial (M1.3), may supply a repository built
  // with a fixed time zone or clock.
  | { repository: LocalRepository; storage?: never }
)

/**
 * One repository per mount. The parent keys this provider by context, so a
 * context switch unmounts it and creates a new repository for the new scope.
 */
export function RepositoryProvider({ storage, repository: supplied, children }: RepositoryProviderProps) {
  const [repository] = useState(() => supplied ?? createLocalRepository(storage))
  return <RepositoryContext.Provider value={repository}>{children}</RepositoryContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useRepository(): LocalRepository {
  const repository = useContext(RepositoryContext)
  if (!repository) throw new Error('Music Tree data is not available outside its RepositoryProvider.')
  return repository
}
