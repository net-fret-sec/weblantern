<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { ToolId } from '../../shared/types'

const props = defineProps<{
  id: ToolId
  label: string
  description: string
  active: boolean
}>()

const emit = defineEmits<{
  toggle: [id: ToolId, active: boolean]
}>()

const { t } = useI18n()

function handleToggle(): void {
  emit('toggle', props.id, !props.active)
}
</script>

<template>
  <div
    class="tool-card card mb-2"
    :class="{ 'border-primary': active }"
  >
    <div class="card-body py-2 px-3">
      <div class="d-flex align-items-center justify-content-between gap-2">
        <div class="flex-grow-1 min-width-0">
          <h6 class="card-title mb-0 text-truncate">{{ label }}</h6>
          <p class="card-text text-body-secondary small mb-0 mt-1">
            {{ description }}
          </p>
        </div>
        <div class="form-check form-switch mb-0 flex-shrink-0">
          <input
            :id="`tool-toggle-${id}`"
            class="form-check-input"
            type="checkbox"
            role="switch"
            :checked="active"
            :aria-label="t('toolCard.activateLabel', { label })"
            @change="handleToggle"
          />
        </div>
      </div>

      <div v-if="active" class="mt-2">
        <slot />
      </div>
    </div>
  </div>
</template>
