import api from '@/api/client'
import type { AdminOverview } from '@/types/adminOverview'

export const adminOverviewApi = {
  /** Home summary of every tab. Cached 60 s server-side; `refresh` bypasses it. */
  get(refresh = false) {
    return api.get<AdminOverview>('/admin/overview', { params: refresh ? { refresh: 1 } : undefined })
  },
}
