/** GET /admin/overview — each section is its numbers, or `{ error }` if that source failed. */
type Section<T> = T | { error: string }

export type AdminOverview = {
  generatedAt: string
  istDate: string
  live: Section<{
    onlineUsers: number
    hostsLive: number | null
    viewers: number | null
    callsActive: number | null
    liveStreams: number
  }>
  users: Section<{
    total: number
    registeredToday: number
    registeredYesterday: number
    registered7d: number
    scheduledDeletion: number
  }>
  face: Section<{
    stuckSessions: number
    pendingDuplicates: number
    verifiedUsers: number
    failedProfiles: number
  }>
  agency: Section<{
    agencies: number
    paused: number
    hosts: number
    todayEarningsPoints: string
    pendingApplications: number
  }>
  payroll: Section<{
    openWithdrawals: number
    openPoints: string
    disputed: number
    byStatus: Record<string, number>
  }>
  gifts: Section<{ sentToday: number; coinsSpentToday: number; luckyCoinsToday: number }>
  finance: Section<{
    operatingProfitTodayUsd: string
    operatingProfitMonthUsd: string
    openLedgerFlags: number
  }>
  payments: Section<{ reviewPayins: number; payoutsNeedingAction: number }>
  support: Section<{ openTickets: number; unassigned: number }>
  moderation: Section<{ activeRestrictions: number }>
  deletions: Section<{ open: number }>
  otp: Section<{ monthCount: number; monthCostMinor: number; currency: string }>
  push: Section<{ sent: number; failed: number; skipped: number; total: number }>
  hostInvitations: Section<{
    enabled: boolean
    invitations: number
    active: number
    rewardsPaid: number
    pointsPaid: string
  }>
  infra: Section<{ gcpMonthNet: number | null; currency: string | null; openInfraFlags: number }>
}
