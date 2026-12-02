<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { userTagsApi } from '@/api/userTags'
import type { AdminTagSummary, AdminTagUser } from '@/types/userTags'
import { isAutoDerivedAdminTag, matchManualBadge, normalizeAdminTagKey } from '@/constants/adminBadgeTags'
import { formatNumber } from '@/utils/format'
import { apiErrorMessage } from '@/utils/apiError'
import { showToast } from '@/utils/toast'

const PAGE_SIZE = 50
const TAG_MAX_LENGTH = 50

const route = useRoute()
const router = useRouter()

const tags = ref<AdminTagSummary[]>([])
const taggedUsers = ref(0)
const loadingTags = ref(false)
const tagFilter = ref('')

const users = ref<AdminTagUser[]>([])
const total = ref(0)
const page = ref(1)
const loadingUsers = ref(false)
const userFilter = ref('')

const newTag = ref('')
const creating = ref(false)
const createError = ref('')
const deleting = ref(false)

/** Selected tag key lives in the URL (?tag=royalhost&page=2) so Back from user detail restores it. */
const selectedKey = computed(() => {
  const q = route.query.tag
  return typeof q === 'string' && q ? normalizeAdminTagKey(q) : ''
})
const selectedTag = computed(() => tags.value.find((t) => t.key === selectedKey.value) ?? null)

const visibleTags = computed(() => {
  const q = normalizeAdminTagKey(tagFilter.value)
  if (!q) return tags.value
  return tags.value.filter((t) => t.key.includes(q) || t.variants.some((v) => normalizeAdminTagKey(v).includes(q)))
})

const visibleUsers = computed(() => {
  const q = userFilter.value.trim().toLowerCase()
  if (!q) return users.value
  return users.value.filter(
    (u) =>
      u.username.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.displayPublicId.includes(q) ||
      u.publicId.includes(q),
  )
})

const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * PAGE_SIZE + 1))
const rangeEnd = computed(() => Math.min(page.value * PAGE_SIZE, total.value))

function tagKind(tag: AdminTagSummary): 'badge' | 'derived' | null {
  if (tag.variants.some((v) => matchManualBadge(v))) return 'badge'
  if (tag.variants.some((v) => isAutoDerivedAdminTag(v))) return 'derived'
  return null
}

function userLabel(user: AdminTagUser) {
  return user.name || user.username || user.displayPublicId
}

function userInitial(user: AdminTagUser) {
  return userLabel(user).charAt(0).toUpperCase() || '?'
}

function otherTags(user: AdminTagUser) {
  return user.adminTags.filter((t) => normalizeAdminTagKey(t) !== selectedKey.value)
}

function formatDate(iso: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString()
}

async function loadTags() {
  loadingTags.value = true
  try {
    const { data } = await userTagsApi.listTags()
    tags.value = data.tags ?? []
    taggedUsers.value = data.taggedUsers ?? 0
    if (!selectedKey.value && tags.value[0]) selectTag(tags.value[0])
  } catch {
    tags.value = []
  } finally {
    loadingTags.value = false
  }
}

async function loadUsers() {
  const tag = selectedTag.value
  if (!tag) {
    users.value = []
    total.value = 0
    return
  }
  const requestedKey = tag.key
  const requestedPage = page.value
  loadingUsers.value = true
  try {
    const { data } = await userTagsApi.listTagUsers(tag.label, requestedPage, PAGE_SIZE)
    // Ignore a slow response for a tag/page the admin already moved away from.
    if (requestedKey !== selectedKey.value || requestedPage !== page.value) return
    users.value = data.users ?? []
    total.value = data.total ?? 0
  } catch {
    users.value = []
    total.value = 0
  } finally {
    loadingUsers.value = false
  }
}

/** Adds a tag exactly as typed (only surrounding spaces are trimmed) and opens it. */
async function createTag() {
  createError.value = ''
  const value = newTag.value.trim()
  if (!value) {
    createError.value = 'Type a tag first.'
    return
  }
  creating.value = true
  try {
    const { data } = await userTagsApi.createDefinition(value)
    newTag.value = ''
    tagFilter.value = ''
    showToast(`Tag “${data.definition.value}” created. Assign it from a user's detail page.`, 'success')
    await loadTags()
    void router.replace({ query: { tag: data.definition.key } })
  } catch (e) {
    createError.value = apiErrorMessage(e, 'Could not create the tag.')
  } finally {
    creating.value = false
  }
}

async function deleteSelectedDefinition() {
  const tag = selectedTag.value
  const def = tag?.definition
  if (!tag || !def) return
  const ok = window.confirm(
    `Remove “${def.value}” from the tag list?\n\n` +
      (tag.userCount > 0
        ? `${tag.userCount} ${tag.userCount === 1 ? 'user keeps' : 'users keep'} the tag; remove it from each user in their detail page if needed. `
        : '') +
      'It will no longer be offered in user detail.',
  )
  if (!ok) return
  deleting.value = true
  try {
    await userTagsApi.deleteDefinition(def.id)
    showToast(`Tag “${def.value}” removed from the list.`, 'success')
    await loadTags()
    if (!tags.value.some((t) => t.key === tag.key)) {
      if (tags.value[0]) selectTag(tags.value[0])
      else void router.replace({ query: {} })
    }
  } catch (e) {
    showToast(apiErrorMessage(e, 'Could not remove the tag.'), 'error')
  } finally {
    deleting.value = false
  }
}

function selectTag(tag: AdminTagSummary) {
  userFilter.value = ''
  void router.replace({ query: { ...route.query, tag: tag.key, page: undefined } })
}

function goToPage(next: number) {
  if (next < 1 || next > pageCount.value) return
  void router.replace({ query: { ...route.query, page: next > 1 ? String(next) : undefined } })
}

watch(
  () => [selectedKey.value, route.query.page, tags.value.length] as const,
  () => {
    const p = Number(route.query.page)
    page.value = Number.isInteger(p) && p > 0 ? p : 1
    void loadUsers()
  },
)

onMounted(() => {
  void loadTags()
})
</script>

<template>
  <div class="admin-page">
    <div>
      <h1 class="text-xl font-semibold">User Tags</h1>
      <p class="mt-1 text-sm text-admin-subtext">
        Create tags here, assign them from a user's detail page (Badge tags), and see who carries
        each one. A created tag is saved exactly as you type it. Spellings that differ only in
        case, spaces or underscores are grouped. Derived badges (agency, coinseller, VIP, RICH) are
        computed live and are not listed here.
      </p>
    </div>

    <div class="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <!-- Tag list -->
      <aside class="admin-card flex flex-col gap-3 lg:max-h-[calc(100vh-180px)]">
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="text-sm font-semibold">Tags</h2>
          <span class="text-xs text-admin-subtext tabular-nums">
            {{ formatNumber(taggedUsers) }} tagged users
          </span>
        </div>
        <form class="flex flex-col gap-1" @submit.prevent="createTag">
          <div class="flex gap-2">
            <input
              v-model="newTag"
              type="text"
              class="admin-input min-w-0 flex-1"
              :maxlength="TAG_MAX_LENGTH"
              placeholder="New tag, e.g. Top Talent"
              aria-label="New tag"
              :disabled="creating"
              @input="createError = ''"
            />
            <button type="submit" class="admin-btn-primary text-xs" :disabled="creating || !newTag.trim()">
              {{ creating ? 'Adding…' : 'Add' }}
            </button>
          </div>
          <p v-if="createError" class="text-xs text-admin-danger">{{ createError }}</p>
          <p v-else class="text-[11px] text-admin-subtext">Saved exactly as typed (case kept).</p>
        </form>
        <input
          v-model="tagFilter"
          type="text"
          class="admin-input"
          placeholder="Filter tags…"
          aria-label="Filter tags"
        />
        <p v-if="loadingTags && !tags.length" class="text-sm text-admin-subtext">Loading tags…</p>
        <p v-else-if="!tags.length" class="text-sm text-admin-subtext">No tags yet. Add one above.</p>
        <p v-else-if="!visibleTags.length" class="text-sm text-admin-subtext">No tag matches.</p>
        <nav
          v-else
          class="admin-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-y-auto lg:overflow-x-visible"
          aria-label="Tags"
        >
          <button
            v-for="tag in visibleTags"
            :key="tag.key"
            type="button"
            class="flex shrink-0 items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors"
            :class="
              tag.key === selectedKey
                ? 'border-admin-accent bg-admin-accent/10 text-admin-accent'
                : 'border-transparent hover:border-admin-border hover:bg-admin-bg/60'
            "
            :aria-current="tag.key === selectedKey ? 'true' : undefined"
            @click="selectTag(tag)"
          >
            <span class="min-w-0">
              <span class="block truncate font-medium">{{ tag.label }}</span>
              <span v-if="tag.definition" class="text-[11px] text-admin-subtext">Created tag</span>
              <span v-else-if="tagKind(tag) === 'badge'" class="text-[11px] text-admin-subtext">App badge</span>
              <span
                v-else-if="tagKind(tag) === 'derived'"
                class="text-[11px] text-admin-warn"
                title="Stored copy of a label the backend now derives automatically; the app shows the derived value."
              >
                Stale derived label
              </span>
            </span>
            <span class="rounded-full bg-admin-bg px-2 py-0.5 text-xs tabular-nums text-admin-subtext">
              {{ formatNumber(tag.userCount) }}
            </span>
          </button>
        </nav>
      </aside>

      <!-- Users with the selected tag -->
      <section class="admin-card min-w-0">
        <template v-if="selectedTag">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div class="min-w-0">
              <h2 class="truncate text-base font-semibold">{{ selectedTag.label }}</h2>
              <p class="text-xs text-admin-subtext">
                {{ formatNumber(total) }} {{ total === 1 ? 'user' : 'users' }}, newest account first
                <template v-if="selectedTag.variants.length > 1">
                  · stored as {{ selectedTag.variants.map((v) => `“${v}”`).join(', ') }}
                </template>
              </p>
            </div>
            <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                v-model="userFilter"
                type="text"
                class="admin-input sm:w-64"
                placeholder="Filter this page by name or ID…"
                aria-label="Filter users on this page"
              />
              <button
                v-if="selectedTag.definition"
                type="button"
                class="admin-btn-danger text-xs"
                :disabled="deleting"
                @click="deleteSelectedDefinition"
              >
                {{ deleting ? 'Removing…' : 'Remove from list' }}
              </button>
            </div>
          </div>

          <p v-if="loadingUsers && !users.length" class="mt-6 text-sm text-admin-subtext">Loading users…</p>
          <p v-else-if="!users.length && selectedTag.userCount === 0" class="mt-6 text-sm text-admin-subtext">
            No user has this tag yet. Open a user's detail page and pick it under Badge tags.
          </p>
          <p v-else-if="!users.length" class="mt-6 text-sm text-admin-subtext">
            No users on this page.
          </p>
          <p v-else-if="!visibleUsers.length" class="mt-6 text-sm text-admin-subtext">
            No user on this page matches “{{ userFilter }}”.
          </p>

          <div
            v-if="visibleUsers.length"
            class="admin-table-wrap mt-4"
            :class="{ 'opacity-60': loadingUsers }"
          >
            <table class="admin-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Status</th>
                  <th>Country</th>
                  <th>Other tags</th>
                  <th>Joined</th>
                  <th>Last active</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="user in visibleUsers"
                  :key="user.userId"
                  class="cursor-pointer"
                  @click="router.push(`/admin/users/${user.userId}`)"
                >
                  <td>
                    <div class="flex items-center gap-3">
                      <img
                        v-if="user.avatarUrl"
                        :src="user.avatarUrl"
                        :alt="userLabel(user)"
                        class="h-9 w-9 rounded-full object-cover"
                        loading="lazy"
                      />
                      <div
                        v-else
                        class="flex h-9 w-9 items-center justify-center rounded-full bg-admin-accent/20 text-xs font-bold text-admin-accent"
                      >
                        {{ userInitial(user) }}
                      </div>
                      <div class="min-w-0">
                        <p class="truncate font-medium">{{ userLabel(user) }}</p>
                        <p class="font-mono text-xs text-admin-subtext">
                          {{ user.displayPublicId }} · @{{ user.username }}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span class="rounded bg-admin-bg px-2 py-0.5 text-xs capitalize">{{ user.status }}</span>
                    <span v-if="user.isAgent" class="ml-1 rounded bg-admin-bg px-2 py-0.5 text-xs">Agent</span>
                  </td>
                  <td class="text-xs">{{ user.country ?? '—' }}</td>
                  <td>
                    <div class="flex max-w-[240px] flex-wrap gap-1">
                      <span
                        v-for="t in otherTags(user)"
                        :key="t"
                        class="rounded bg-admin-bg px-2 py-0.5 text-xs"
                      >
                        {{ t }}
                      </span>
                      <span v-if="!otherTags(user).length" class="text-xs text-admin-muted">—</span>
                    </div>
                  </td>
                  <td class="text-xs tabular-nums">{{ formatDate(user.createdAt) }}</td>
                  <td class="text-xs tabular-nums">{{ formatDate(user.lastActiveAt) }}</td>
                  <td class="text-right">
                    <RouterLink
                      :to="`/admin/users/${user.userId}`"
                      class="admin-btn-secondary text-xs"
                      @click.stop
                    >
                      View
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="total > PAGE_SIZE" class="admin-pagination mt-4">
            <span class="tabular-nums">
              {{ formatNumber(rangeStart) }}–{{ formatNumber(rangeEnd) }} of {{ formatNumber(total) }}
            </span>
            <div>
              <button
                type="button"
                class="admin-btn-secondary text-xs"
                :disabled="page <= 1 || loadingUsers"
                @click="goToPage(page - 1)"
              >
                Previous
              </button>
              <span class="self-center text-xs tabular-nums">Page {{ page }} / {{ pageCount }}</span>
              <button
                type="button"
                class="admin-btn-secondary text-xs"
                :disabled="page >= pageCount || loadingUsers"
                @click="goToPage(page + 1)"
              >
                Next
              </button>
            </div>
          </div>
        </template>

        <p v-else-if="!loadingTags && tags.length" class="text-sm text-admin-subtext">
          Pick a tag to see who carries it.
        </p>
      </section>
    </div>
  </div>
</template>
