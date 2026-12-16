/** Host Invitation Bonus (ol-node-rest docs/flow-md/host-invitation-flow.md). */

export type HostInvitationStatus = 'ACTIVE' | 'COMPLETED' | 'INELIGIBLE' | 'VOID'

export interface HostInvitationTaskView {
  task: string
  order: number
  phase: 1 | 2
  kind: 'FACE' | 'LIVE' | 'RECEIVE'
  label: string
  unit: 'seconds' | 'points' | 'boolean'
  rewardPoints: string
  stageSize: string
  cumulativeTarget: string
  stageProgress: string
  remaining: string
  progressPercent: number
  achieved: boolean
  credited: boolean
  creditedAt: string | null
  ledgerEntryId: string | null
}

export interface HostInvitationInviteeView {
  inviteeUserId: string
  publicId: string
  displayName: string
  avatarUrl: string | null
  status: HostInvitationStatus
  statusReason: string | null
  boundAt: string
  evaluatedAt: string | null
  progress: { faceVerified: boolean; liveSecondsCapped: string; receivedPoints: string }
  rewardsPaidCount: number
  /** Rewards the inviter earned from this invitee. */
  pointsCredited: string
  pointsPending: string
  /** The invitee's own receiving points since joining (gifts + call minutes). */
  earnings: string
  tasks: HostInvitationTaskView[]
}

export interface AdminUserHostInvitations {
  invitedBy: {
    inviter: { userId: string; publicId: string; displayName: string; avatarUrl: string | null } | null
    inviteCode: string
    status: HostInvitationStatus
    statusReason: string | null
    boundAt: string
    inviteeDeviceId: string | null
    /** Stable phone id at signup (X-Stable-Device-Id); null for older app builds. */
    inviteeStableDeviceId?: string | null
    rewardsPaidCount: number
    pointsPaid: string
  } | null
  summary: {
    invited: number
    byStatus: Record<HostInvitationStatus, number>
    rewardsPaid: number
    pointsEarned: string
    maxRewardPointsPerInvite: string
  }
  invitees: HostInvitationInviteeView[]
  nextCursor: string | null
}

export interface HostInvitationConfigDto {
  enabled: boolean
  liveDailyCapMinutes: number
  /** Effective reward per task key (points as strings). */
  taskRewards: Record<string, string>
  defaultTaskRewards: Record<string, string>
  maxRewardPointsPerInvite: string
  /**
   * What the app's invitee table "Earning" column shows. Missing on an older backend
   * (treated as INVITEE_RECEIVED).
   */
  appEarningsColumn?: HostInvitationAppEarningsColumn
  updatedAt: string
}

export type HostInvitationAppEarningsColumn = 'INVITEE_RECEIVED' | 'INVITER_REWARD'

/** Task keys in spec order, with the admin label (targets are fixed in code). */
export const HOST_INVITATION_TASK_LABELS: Array<{ key: string; label: string }> = [
  { key: 'FACE_VERIFIED', label: 'Face verification' },
  { key: 'LIVE_14H', label: 'Live 14 h' },
  { key: 'LIVE_60H', label: 'Live 60 h more (74 h total)' },
  { key: 'LIVE_180H', label: 'Live 180 h more (254 h total)' },
  { key: 'RECEIVE_100K', label: 'Receive 100K' },
  { key: 'RECEIVE_300K', label: 'Receive 300K more (400K total)' },
  { key: 'RECEIVE_600K', label: 'Receive 600K more (1M total)' },
  { key: 'RECEIVE_1M', label: 'Receive 1M more (2M total)' },
  { key: 'RECEIVE_2M', label: 'Receive 2M more (4M total)' },
  { key: 'RECEIVE_3M', label: 'Receive 3M more (7M total)' },
]

export interface HostInvitationUserCard {
  userId: string
  publicId: string
  currentPublicId?: string
  displayName: string
  avatarUrl: string | null
  accountStatus: string | null
}

export interface HostInvitationOverview {
  range: { from: string | null; to: string | null }
  invitations: { total: number; byStatus: Record<HostInvitationStatus, number>; inviters: number }
  flaggedByReason: Array<{ reason: string; count: number }>
  paid: {
    allTime: { rewards: number; points: string }
    inRange: { rewards: number; points: string }
  }
  config: HostInvitationConfigDto
}

export interface HostInvitationAdminRow {
  invitee: HostInvitationUserCard
  inviter: HostInvitationUserCard
  inviteCode: string
  status: HostInvitationStatus
  statusReason: string | null
  statusChangedAt: string | null
  boundAt: string
  inviteeDeviceId: string | null
  progress: { faceVerified: boolean; liveSecondsCapped: string; receivedPoints: string }
  earnings: string
  rewardsPaidCount: number
  pointsPaid: string
}

export interface HostInvitationAdminList {
  items: HostInvitationAdminRow[]
  nextCursor: string | null
}

export type HostInvitationTopSort = 'points' | 'invited' | 'ineligible'

export interface HostInvitationTopInviterRow {
  rank: number
  inviter: Omit<HostInvitationUserCard, 'currentPublicId'>
  invited: number
  active: number
  completed: number
  ineligible: number
  voided: number
  ineligiblePercent: number
  rewardsPaid: number
  pointsPaid: string
}

export interface HostInvitationTopInviters {
  sort: HostInvitationTopSort
  range: { from: string | null; to: string | null }
  items: HostInvitationTopInviterRow[]
}

export interface HostInvitationAdminListParams {
  limit?: number
  cursor?: string
  status?: HostInvitationStatus | ''
  reason?: string
  inviter?: string
  invitee?: string
  from?: string
  to?: string
}
