/** A tag created on the User Tags page. `value` is exactly as typed and is what gets stored on users. */
export interface AdminTagDefinition {
  id: string
  value: string
  /** Match key: lower-case, spaces/underscores removed. */
  key: string
  createdAt: string
}

/** GET /admin/user-tags — one tag group (case, spaces and underscores ignored). */
export interface AdminTagSummary {
  key: string
  /** Created value for a defined tag, else the most common stored spelling. */
  label: string
  /** Every stored spelling grouped under this key (empty when nobody has it yet). */
  variants: string[]
  userCount: number
  /** Set when the tag was created on the User Tags page. */
  definition: AdminTagDefinition | null
}

export interface AdminTagListResponse {
  tags: AdminTagSummary[]
  /** Non-deleted users with at least one stored tag. */
  taggedUsers: number
}

export interface AdminTagDefinitionsResponse {
  definitions: AdminTagDefinition[]
}

export interface AdminTagDefinitionResponse {
  definition: AdminTagDefinition
}

export interface AdminTagUser {
  userId: string
  name: string
  username: string
  publicId: string
  displayPublicId: string
  avatarUrl: string | null
  status: string
  isAgent: boolean
  country: string | null
  adminTags: string[]
  createdAt: string
  lastActiveAt: string | null
}

/** GET /admin/user-tags/users */
export interface AdminTagUsersResponse {
  tag: string
  page: number
  limit: number
  total: number
  users: AdminTagUser[]
}
