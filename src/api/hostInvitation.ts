import api from '@/api/client'
import type { AdminUserHostInvitations, HostInvitationConfigDto } from '@/types/hostInvitation'

/** Host Invitation Bonus admin endpoints (ol-node-rest admin-host-invitation.routes.ts). */
export const hostInvitationApi = {
  getUserInvitations(userId: string, params: { limit?: number; cursor?: string } = {}) {
    return api.get<AdminUserHostInvitations>(`/admin/users/${userId}/host-invitations`, { params })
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

  updateConfig(payload: { enabled: boolean; liveDailyCapMinutes: number }) {
    return api.put<HostInvitationConfigDto>('/admin/system-settings/host-invitation', payload)
  },
}
