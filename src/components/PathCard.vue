<script setup lang="ts">
import type { Tone } from '../core/types'

withDefaults(defineProps<{
  title: string
  duration: number
  limit?: number
  status?: { tone: Tone; text: string }
  note?: string
  detail?: boolean
  stops: { name: string; lines: string[]; duration: number }[]
  choices: { label: string; response: number }[]
}>(), { detail: true, limit: undefined, status: undefined, note: undefined })
</script>

<template>
  <article class="path-card">
    <div class="path-head">
      <h3>{{ title }}</h3>
      <StatusPill v-if="status" :tone="status.tone">{{ status.text }}</StatusPill>
    </div>
    <p class="path-route">
      <template v-for="(stop, index) in stops" :key="index">
        <span class="path-stop">{{ stop.name }}</span>
        <span v-if="index < choices.length" class="path-edge">→<small v-if="choices[index].label">「{{ choices[index].label }}」留 {{ choices[index].response }} 秒</small></span>
      </template>
    </p>
    <p v-if="note" class="path-note" role="alert">{{ note }}</p>
    <ul v-if="detail" class="path-lines">
      <li v-for="(stop, index) in stops" :key="index">
        <strong>{{ stop.name }}</strong>
        <span>{{ stop.lines.length ? stop.lines.join(' ／ ') : '该段没有可排的意群。' }}</span>
        <small>{{ stop.duration.toFixed(1) }} 秒</small>
      </li>
    </ul>
    <small class="path-total">合计 {{ duration.toFixed(1) }} 秒<template v-if="limit !== undefined"> / 约定 {{ limit }} 秒</template></small>
  </article>
</template>
