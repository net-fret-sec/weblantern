<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PageOutlineItem, PageOutlineSnapshot } from '../../../shared/types'

const props = defineProps<{
  snapshot: PageOutlineSnapshot | null
}>()

const emit = defineEmits<{
  addItem: [item: PageOutlineItem]
}>()

const { t } = useI18n()

interface FlatHeading {
  item: PageOutlineItem
  depth: number
}

function flattenHeadings(items: PageOutlineItem[], depth = 0): FlatHeading[] {
  return items.flatMap((item) => [
    { item, depth },
    ...flattenHeadings(item.children ?? [], depth + 1),
  ])
}

const flatHeadings = computed(() => flattenHeadings(props.snapshot?.headings ?? []))

function itemMeta(item: PageOutlineItem): string {
  const parts = [
    item.level ? `H${item.level}` : '',
    item.role ? `role=${item.role}` : '',
    item.hiddenReason ?? '',
  ].filter(Boolean)
  return parts.join(' · ')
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
          :style="{ paddingLeft: `${depth * 14}px` }"
        >
          <span class="font-monospace small text-body-secondary me-1">H{{ item.level }}</span>
          <span>{{ item.label }}</span>
          <button
            class="btn btn-sm btn-outline-secondary py-0 ms-auto"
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
          { key: 'forms', label: t('pageOutline.sections.forms'), items: snapshot.forms },
          { key: 'regions', label: t('pageOutline.sections.regions'), items: snapshot.regions },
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
        <div v-for="item in section.items" :key="item.id" class="outline-row">
          <span>{{ item.label }}</span>
          <span v-if="itemMeta(item)" class="small text-body-secondary ms-1">{{ itemMeta(item) }}</span>
          <button
            class="btn btn-sm btn-outline-secondary py-0 ms-auto"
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
