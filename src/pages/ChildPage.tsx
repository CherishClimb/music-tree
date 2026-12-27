import { GrowthReveal } from '../growth/GrowthReveal'
import { growthSnapshot, type GrowthMemory } from '../growth/growthMemory'
import type { Locale } from '../i18n/messages'
import { useCallback, useMemo, useState } from 'react'
import { HomeworkMissionCard } from '../components/child/HomeworkMissionCard'
import { RecentRewardCard } from '../components/child/RecentRewardCard'
import { StageProgress } from '../components/child/StageProgress'
import { TodayPracticeCard } from '../components/child/TodayPracticeCard'
import { MusicTreeStory } from '../components/child/MusicTreeStory'
import { MusicFriends } from '../components/creatures/MusicFriends'
import { MusicTree } from '../components/tree/MusicTree'
import { useRepository } from '../data/RepositoryProvider'
import { calculateStageProgress } from '../domain/childStageProgress'
import { TREE_STAGE_BLUEPRINTS, type TreeStage } from '../domain/treeStageBlueprints'
import { CHILD_AVATARS } from '../domain/avatarOptions'
import { AvatarIllustration } from '../components/profile/AvatarIllustration'
import { deriveInactivityTreeState } from '../domain/treeInactivity'
import { isLeafLossImminent } from '../domain/leafLossWarning'
import { selectLatestParentNote } from '../domain/parentNote'
import type { HomeworkItem, PracticeRecord, TreeState } from '../domain/types'
import { isVacationDay } from '../domain/vacation'
import type { ParentReward } from '../domain/parentReward'
import { localCalendarDate } from '../domain/localCalendarDate'
import { selectDailyWater } from '../domain/water'
import { replayHealth } from '../domain/health'
import type { LeafState } from '../domain/leafGrowth'
import { PostcardEntry, type PostcardAccess } from '../memories/postcards/PostcardStudio'

// `today` (M1.3): an optional simulated display date for the memory-only
// tutorial. Omitted, the page uses the system's local date exactly as before.
// `postcards` (MT-E1.1): the trusted, resolved context of a ready account or
// guest tree, supplied only by CloudApp/GuestApp through App. Omitted (Welcome
// samples, tutorial, any other use), the page has no postcard entry.
type ChildPageProps = { growth?: GrowthMemory; growthLocale?: Locale; treeState?: TreeState; practiceRecords?: PracticeRecord[]; homeworkItems?: HomeworkItem[]; parentRewards?: ParentReward[]; leafState?: LeafState; onParentRewardsChange?: (rewards: ParentReward[]) => void; today?: string; postcards?: PostcardAccess }

export function ChildPage({ growth, growthLocale = 'en', treeState: suppliedTreeState, practiceRecords, homeworkItems, parentRewards: suppliedParentRewards, leafState: suppliedLeafState, onParentRewardsChange, today: suppliedToday, postcards }: ChildPageProps = {}) {
  const repository = useRepository()
  const revealSnapshot = growth ? growthSnapshot(repository) : null
  const profile = useMemo(() => repository.getChildProfile(), [repository])
  const avatar = CHILD_AVATARS.find((option) => option.id === profile.avatarId) ?? CHILD_AVATARS[0]
  const treeState = suppliedTreeState ?? repository.getTreeState()
  const practice = practiceRecords ?? repository.getPracticeRecords()
  const homework = (homeworkItems ?? repository.getHomeworkItems()).filter((item) => item.status === 'active')
  const lessonEvaluations = useMemo(() => repository.getLessonEvaluations(), [repository])
  const learningCycles = useMemo(() => repository.getLearningCycles(), [repository])
  const completedPieces = useMemo(() => repository.getCompletedPieces(), [repository])
  const fruits = useMemo(() => repository.getSpecialFruits(), [repository])
  const stageSnapshots = useMemo(() => repository.getStageEntrySnapshots(), [repository])
  const vacationPeriods = useMemo(() => repository.getVacationPeriods(), [repository])
  const parentRewards = suppliedParentRewards ?? repository.getParentRewards()
  const today = suppliedToday ?? localCalendarDate()
  const vacationToday = isVacationDay(today, vacationPeriods)
  const [magicMessage, setMagicMessage] = useState(() => vacationToday ? `The Music Tree is resting while ${profile.displayName} is on holiday.` : selectLatestParentNote(practice, today))
  const [storyOpen, setStoryOpen] = useState(false)
  const closeStory = useCallback(() => setStoryOpen(false), [])
  const leafState = suppliedLeafState ?? repository.getLeafState(today)
  // Read-only: the nibbler appears only when the existing leaf-loss rule would
  // remove leaves after the next missed day, on the date reconciliation uses.
  const leafPunishmentLedger = repository.getLeafPunishmentLedger()
  const leafLossImminent = isLeafLossImminent({
    ledger: leafPunishmentLedger,
    practiceRecords: practice,
    vacationPeriods,
    currentDate: suppliedToday ?? (leafPunishmentLedger ? localCalendarDate(undefined, leafPunishmentLedger.timeZone) : today),
  })
  const visualTreeState = useMemo(() => {
    const treeWithVisibleLeaves = { ...treeState, leafCount: leafState.visibleLeafCount }
    // Inactivity keeps only its temporary glow dimming; it no longer shows the nibbler.
    const dimmedTree = vacationToday ? treeWithVisibleLeaves : deriveInactivityTreeState(treeWithVisibleLeaves, today)
    return { ...dimmedTree, creatureState: leafLossImminent ? 'watching' as const : 'hidden' as const }
  }, [treeState, leafState.visibleLeafCount, today, vacationToday, leafLossImminent])
  const todayRecords = practice.filter((record) => record.date === today)
  const todayWater = selectDailyWater(practice, profile.id, today)
  const currentHealth = replayHealth({ practiceRecords: practice, lessonEvaluations, currentDate: today, vacationPeriods }).currentHealth
  const stage = Math.min(5, Math.max(1, treeState.stage)) as TreeStage
  const progressionStage = Math.min(4, stage) as 1 | 2 | 3 | 4
  const currentStageEntry = [...stageSnapshots].reverse().find((snapshot) => snapshot.newStage === stage)?.stageEntryDate
  const progress = calculateStageProgress({
    currentStage: progressionStage,
    stageEntryDate: currentStageEntry ?? practice.map((record) => record.date).sort()[0] ?? today,
    currentDate: today,
    practiceRecords: practice.map((record) => ({ id: record.id, date: record.date, minutes: record.minutes, quality: record.quality, achievements: record.achievements, valid: true, saved: true })),
    learningCycles,
    lessonEvaluations,
    completedPieces,
    concertRecords: repository.getConcerts(),
    vacationPeriods,
  })
  const unopenedFruit = fruits.find((fruit) => fruit.status === 'unopened')
  const selectParentReward = (reward: ParentReward) => {
    setMagicMessage(reward.title)
    if (reward.status === 'claimed' || !window.confirm(`Pick this ${reward.fruitType} reward?\n\n${reward.title}`)) return
    repository.claimParentReward(reward.id)
    onParentRewardsChange?.(repository.getParentRewards())
    setMagicMessage(`${reward.title} — picked and saved in your reward history.`)
  }

  return (
    <main className="child-page">
      <div className="child-profile-banner"><AvatarIllustration avatarId={avatar.id} className="child-avatar" /><div><p className="child-kicker">Welcome back</p><h1>{profile.displayName}’s Music Tree</h1></div></div>
      <StageProgress currentName={TREE_STAGE_BLUEPRINTS[stage].name} nextName={stage === 5 ? undefined : TREE_STAGE_BLUEPRINTS[progress.nextStage as TreeStage].name} percentage={stage === 5 ? null : progress.percentage} message={stage === 5 ? 'Your grand tree can keep collecting music memories.' : progress.message} structureComplete={stage === 5} />
      <div className="child-game-layout">
        <section className={growth ? 'child-tree-scene growth-discovery-scene' : 'child-tree-scene'} aria-label="Your magical Music Tree">
          <div className="child-tree-glow" />
          <button type="button" className="story-button" aria-haspopup="dialog" onClick={() => setStoryOpen(true)}><span aria-hidden="true">📖</span> Story</button>
          <MusicFriends repository={repository} placementEnabled><MusicTree discoveryDecorations={Boolean(growth)} treeState={visualTreeState} stage={stage} childAvatarId={profile.avatarId} parentRewards={parentRewards} onParentRewardSelect={selectParentReward} onLeafSelect={() => setMagicMessage('A new crystal leaf is humming your song.')} onFlowerSelect={() => setMagicMessage('This flower bloomed from your careful practice.')} onFruitSelect={() => setMagicMessage('This fruit remembers a piece you completed.')} />{growth && revealSnapshot && <GrowthReveal key={JSON.stringify(revealSnapshot)} memory={growth} snapshot={revealSnapshot} locale={growthLocale} />}</MusicFriends>
          <p className="tree-whisper" role="status">{magicMessage}</p>
          {unopenedFruit && <button type="button" className="surprise-fruit-button" onClick={() => setMagicMessage('A surprise fruit is waiting to be opened with your family!')}>✦ Unopened surprise fruit</button>}
        </section>
        <div className="child-side-cards">
          <HomeworkMissionCard items={homework} />
          <TodayPracticeCard practised={todayRecords.length > 0} minutes={todayRecords.reduce((sum, record) => sum + record.minutes, 0)} water={todayWater} health={currentHealth} visibleLeaves={leafState.visibleLeafCount} />
          <RecentRewardCard message={treeState.message} />
          {postcards && <PostcardEntry context={postcards.context} locale={postcards.locale} />}
          <button type="button" className="memories-button" onClick={() => setMagicMessage('Your music memories are sparkling safely in the tree.')}>✧ Visit my music memories</button>
        </div>
      </div>
      {storyOpen && <MusicTreeStory onClose={closeStory} />}
    </main>
  )
}
