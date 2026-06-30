<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PageOutlineItem, PageOutlineSnapshot } from '../../../shared/types'

const props = defineProps<{
  snapshot: PageOutlineSnapshot | null
}>()

const emit = defineEmits<{
  addItem: [item: PageOutlineItem]
  highlightItem: [item: PageOutlineItem | null]
}>()

const { t } = useI18n()

interface FlatHeading {
  item: PageOutlineItem
  depth: number
}

interface OutlineBadge {
  label: string
  className: string
}

function flattenHeadings(items: PageOutlineItem[], depth = 0): FlatHeading[] {
  return items.flatMap((item) => [
    { item, depth },
    ...flattenHeadings(item.children ?? [], depth + 1),
  ])
}

const flatHeadings = computed(() => flattenHeadings(props.snapshot?.headings ?? []))

function itemMeta(item: PageOutlineItem): string {
  const showRoleMeta = item.kind !== 'landmark' && item.kind !== 'region'
  const parts = [
    item.level ? `H${item.level}` : '',
    showRoleMeta && item.role ? `role=${item.role}` : '',
    item.hiddenReason ?? '',
  ].filter(Boolean)
  return parts.join(' · ')
}

function roleLabel(role: string | undefined): string {
  if (!role) return ''
  const labels: Record<string, string> = {
    banner: t('pageOutline.badges.roles.banner'),
    complementary: t('pageOutline.badges.roles.complementary'),
    contentinfo: t('pageOutline.badges.roles.contentinfo'),
    footer: t('pageOutline.badges.roles.footer'),
    header: t('pageOutline.badges.roles.header'),
    main: t('pageOutline.badges.roles.main'),
    navigation: t('pageOutline.badges.roles.navigation'),
    region: t('pageOutline.badges.roles.region'),
    search: t('pageOutline.badges.roles.search'),
    section: t('pageOutline.badges.roles.section'),
    article: t('pageOutline.badges.roles.article'),
  }
  return labels[role] ?? role
}

function shouldShowNameBadge(item: PageOutlineItem): boolean {
  if (item.kind === 'form' || item.kind === 'dialog' || item.kind === 'iframe') return true
  if (item.kind === 'region') return true
  return item.semanticRole === 'navigation' ||
    item.semanticRole === 'complementary' ||
    item.semanticRole === 'search'
}

function hasExplicitName(item: PageOutlineItem): boolean {
  return item.nameSource === 'aria-labelledby' ||
    item.nameSource === 'aria-label' ||
    item.nameSource === 'title'
}

function outlineBadges(item: PageOutlineItem): OutlineBadge[] {
  if (
    item.kind !== 'landmark' &&
    item.kind !== 'region' &&
    item.kind !== 'form' &&
    item.kind !== 'dialog' &&
    item.kind !== 'iframe'
  ) {
    return []
  }

  const badges: OutlineBadge[] = []
  const role = roleLabel(item.semanticRole)
  if (role) {
    badges.push({ label: role, className: 'text-bg-primary' })
  }

  if (item.semanticSource === 'role') {
    badges.push({ label: t('pageOutline.badges.roleSource'), className: 'text-bg-secondary' })
  } else if (item.semanticSource === 'native') {
    badges.push({ label: t('pageOutline.badges.nativeSource'), className: 'text-bg-light' })
  }

  if (item.tagName && item.tagName !== item.semanticRole) {
    badges.push({ label: `<${item.tagName}>`, className: 'text-bg-light' })
  }

  if (shouldShowNameBadge(item)) {
    const isNamed = hasExplicitName(item)
    const label = item.kind === 'iframe'
      ? isNamed
        ? t('pageOutline.badges.titled')
        : t('pageOutline.badges.untitled')
      : isNamed
        ? t('pageOutline.badges.named')
        : t('pageOutline.badges.unnamed')
    badges.push({
      label,
      className: isNamed ? 'text-bg-success' : 'text-bg-warning',
    })
  }

  return badges
}

function headingIssueLabel(item: PageOutlineItem): string {
  const issue = item.headingLevelIssue
  if (!issue) return ''

  if (issue.fromLevel === 0) {
    return t('pageOutline.headingIssueSkippedFromStart', {
      to: issue.toLevel,
      expected: issue.expectedLevel,
    })
  }

  return t('pageOutline.headingIssueSkipped', {
    from: issue.fromLevel,
    to: issue.toLevel,
    expected: issue.expectedLevel,
  })
}
</script>

<template>
  <section class="mb-3">
    <div v-if="!snapshot" class="text-body-secondary text-center py-4 small">
      {{ t('pageOutline.empty') }}
    </div>

    <div v-else>
      <div class="small text-body-secondary mb-2">
        {{ t('pageOutline.capturedAt', { date: new Date(snapshot.capturedAt).toLocaleTimeString() }) }}
      </div>

      <section class="mb-3">
        <h6 class="small fw-semibold mb-1">{{ t('pageOutline.sections.headings') }}</h6>
        <div v-if="flatHeadings.length === 0" class="small text-body-secondary">
          {{ t('pageOutline.none') }}
        </div>
        <div
          v-for="{ item, depth } in flatHeadings"
          :key="item.id"
          class="outline-row"
          :class="{ 'outline-row-warning': Boolean(item.headingLevelIssue) }"
          :style="{ paddingLeft: `${depth * 14}px` }"
          @pointerenter="emit('highlightItem', item)"
          @pointerleave="emit('highlightItem', null)"
          @focusin="emit('highlightItem', item)"
          @focusout="emit('highlightItem', null)"
        >
          <span class="font-monospace small text-body-secondary me-1">H{{ item.level }}</span>
          <span class="outline-row-label" :title="item.label">{{ item.label }}</span>
          <span class="outline-badges">
            <span
              v-if="item.headingLevelIssue"
              class="badge text-bg-warning outline-issue-badge"
              :title="headingIssueLabel(item)"
            >
              {{ headingIssueLabel(item) }}
            </span>
          </span>
          <button
            class="btn btn-sm btn-outline-secondary py-0 outline-action"
            type="button"
            :aria-label="t('pageOutline.addToLogAria', { label: item.label })"
            :title="t('pageOutline.addToLog')"
            @click="emit('addItem', item)"
          >
            <i class="bi bi-flag" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section
        v-for="section in [
          { key: 'landmarks', label: t('pageOutline.sections.landmarks'), items: snapshot.landmarks },
          { key: 'regions', label: t('pageOutline.sections.regions'), items: snapshot.regions },
          { key: 'forms', label: t('pageOutline.sections.forms'), items: snapshot.forms },
          { key: 'dialogs', label: t('pageOutline.sections.dialogs'), items: snapshot.dialogs },
          { key: 'iframes', label: t('pageOutline.sections.iframes'), items: snapshot.iframes },
          { key: 'hiddenZones', label: t('pageOutline.sections.hidden'), items: snapshot.hiddenZones },
        ]"
        :key="section.key"
        class="mb-3"
      >
        <h6 class="small fw-semibold mb-1">{{ section.label }}</h6>
        <div v-if="section.items.length === 0" class="small text-body-secondary">
          {{ t('pageOutline.none') }}
        </div>
        <div
          v-for="item in section.items"
          :key="item.id"
          class="outline-row"
          @pointerenter="emit('highlightItem', item)"
          @pointerleave="emit('highlightItem', null)"
          @focusin="emit('highlightItem', item)"
          @focusout="emit('highlightItem', null)"
        >
          <span class="outline-row-label" :title="item.label">{{ item.label }}</span>
          <span
            v-if="itemMeta(item)"
            class="outline-row-meta small text-body-secondary ms-1"
            :title="itemMeta(item)"
          >
            {{ itemMeta(item) }}
          </span>
          <span class="outline-badges">
            <span
              v-for="badge in outlineBadges(item)"
              :key="`${item.id}-${badge.label}`"
              class="badge outline-meta-badge"
              :class="badge.className"
            >
              {{ badge.label }}
            </span>
          </span>
          <button
            class="btn btn-sm btn-outline-secondary py-0 outline-action"
            type="button"
            :aria-label="t('pageOutline.addToLogAria', { label: item.label })"
            :title="t('pageOutline.addToLog')"
            @click="emit('addItem', item)"
          >
            <i class="bi bi-flag" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  </section>
</template>
