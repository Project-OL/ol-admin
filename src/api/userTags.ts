import api from '@/api/client'
import type {
  AdminTagDefinitionResponse,
  AdminTagDefinitionsResponse,
  AdminTagListResponse,
  AdminTagUsersResponse,
} from '@/types/userTags'

export const userTagsApi = {
  /** Created tags plus every stored tag, with user counts. */
  listTags() {
    return api.get<AdminTagListResponse>('/admin/user-tags')
  },

  /** Users carrying `tag` (matched ignoring case, spaces, underscores), newest account first. */
  listTagUsers(tag: string, page = 1, limit = 50) {
    return api.get<AdminTagUsersResponse>('/admin/user-tags/users', {
      params: { tag, page, limit },
    })
  },

  /** Tags created on the User Tags page (user detail picker). */
  listDefinitions() {
    return api.get<AdminTagDefinitionsResponse>('/admin/user-tags/definitions')
  },

  /** Create a tag; `value` is stored exactly as typed. */
  createDefinition(value: string) {
    return api.post<AdminTagDefinitionResponse>('/admin/user-tags/definitions', { value })
  },

  /** Remove a created tag from the list (users keep it). */
  deleteDefinition(id: string) {
    return api.delete<AdminTagDefinitionResponse>(
      `/admin/user-tags/definitions/${encodeURIComponent(id)}`,
    )
  },
}
