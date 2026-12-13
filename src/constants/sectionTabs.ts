/** Sub-pages grouped under one sidebar entry. Each keeps its own route + viewName permission. */
export type SectionTab = { to: string; label: string; viewName: string }

export const FACE_VERIFICATION_TABS: SectionTab[] = [
  { to: '/admin/face-verification-sessions', label: 'Stuck sessions', viewName: 'FaceVerificationSessionsView' },
  { to: '/admin/face-duplicates', label: 'Duplicates', viewName: 'FaceDuplicatesView' },
]

export const MESSAGING_TABS: SectionTab[] = [
  { to: '/admin/messages', label: 'Inbox messages', viewName: 'PlatformMessagesView' },
  { to: '/admin/push-notifications', label: 'Push notifications', viewName: 'PushNotificationsView' },
]

export const GIFT_TABS: SectionTab[] = [
  { to: '/admin/gifts', label: 'Gifts', viewName: 'GiftAdminView' },
  { to: '/admin/custom-gifts', label: 'Custom gifts', viewName: 'CustomGiftAdminView' },
]
