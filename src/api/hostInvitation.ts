import api from '@/api/client'
import type {
  AdminUserHostInvitations,
  HostInvitationAdminList,
  HostInvitationAdminListParams,
  HostInvitationAppEarningsColumn,
  HostInvitationConfigDto,
  HostInvitationOverview,
  HostInvitationTopInviters,
  HostInvitationTopSort,
} from '@/types/hostInvitation'

/** Drop empty filter values so the API sees them as "not set". */
function clean<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as Partial<T>
}

/** Host Invitation Bonus admin endpoints (ol-node-rest admin-host-invitation.routes.ts). */
export const hostInvitationApi = {
  getUserInvitations(
    userId: string,
    params: { limit?: number; cursor?: string; sort?: 'recent' | 'rewards' } = {},
  ) {
    return api.get<AdminUserHostInvitations>(`/admin/users/${userId}/host-invitations`, {
      params: clean(params),
    })
  },

  getOverview(params: { from?: string; to?: string } = {}) {
    return api.get<HostInvitationOverview>('/admin/host-invitations/overview', {
      params: clean(params),
    })
  },

  listAll(params: HostInvitationAdminListParams = {}) {
    return api.get<HostInvitationAdminList>('/admin/host-invitations', { params: clean(params) })
  },

  getTopInviters(
    params: { sort?: HostInvitationTopSort; limit?: number; from?: string; to?: string } = {},
  ) {
    return api.get<HostInvitationTopInviters>('/admin/host-invitations/top-inviters', {
      params: clean(params),
    })
  },

  voidInvitation(inviteeUserId: string, reason: string) {
    return api.post<{ inviteeUserId: string; status: string }>(
      `/admin/host-invitations/${inviteeUserId}/void`,
      { reason },
    )
  },

  reinstateInvitation(inviteeUserId: string, reason: string) {
    return api.post<{ inviteeUserId: string; status: string }>(
      `/admin/host-invitations/${inviteeUserId}/reinstate`,
      { reason },
    )
  },

  evaluateNow(inviteeUserId: string) {
    return api.post<{ outcome: string; paidTasks?: string[] }>(
      `/admin/host-invitations/${inviteeUserId}/evaluate`,
      {},
    )
  },

  getConfig() {
    return api.get<HostInvitationConfigDto>('/admin/system-settings/host-invitation')
  },

  updateConfig(payload: {
    enabled: boolean
    liveDailyCapMinutes: number
    taskRewards?: Record<string, number>
    appEarningsColumn?: HostInvitationAppEarningsColumn
  }) {
    return api.put<HostInvitationConfigDto>('/admin/system-settings/host-invitation', payload)
  },
}
