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
  pointsCredited: string
  pointsPending: string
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
  updatedAt: string
}
