<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff, exportPublished } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { changedStops } from '../domain/branching'
import { useWorkspace, workspace } from '../store'
import PathCard from '../components/PathCard.vue'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}

const pathNote = ref('')
const publishError = ref('')
const rehearsal = computed(() => app.state.rehearsal)
const published = computed(() => app.state.published)
const readyCount = computed(() => rehearsal.value?.paths.filter(path => !path.problem && !changedStops(path, app.state.items).length).length ?? 0)
function submitPublish() {
  publishError.value = workspace.publish(pathNote.value)
  if (!publishError.value) pathNote.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证；分支走法签发后，领读人拿到的各条走法以签发时的断句和留时为准。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>

    <div class="work-grid rehearsal-grid">
      <section class="panel">
        <div class="actions"><h2>分支走法签发</h2><StatusPill :tone="published ? 'good' : 'neutral'">{{ published ? '已签发' : '未签发' }}</StatusPill></div>
        <template v-if="rehearsal">
          <p>{{ rowTime(rehearsal.at) }} 排演 · {{ rehearsal.paths.length }} 条走法 · {{ readyCount }} 条可行。签发要求每条走法都在约定时长内读到同一个结尾；签发失败时保留上一版。</p>
          <label class="field"><span>交接说明</span><textarea v-model="pathNote" rows="2" :disabled="app.state.role !== 'reviewer'" placeholder="给周末故事队的提示" /></label>
          <div class="actions action-row">
            <AppButton primary :disabled="app.state.role !== 'reviewer'" @click="submitPublish">签发走法</AppButton>
            <AppButton v-if="published" :disabled="app.state.role === 'reader'" @click="exportPublished(published)">导出签发走法</AppButton>
          </div>
          <p v-if="publishError" class="feedback" role="alert">{{ publishError }}</p>
          <p v-if="app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </template>
        <p v-else>还没有排演走法。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink>生成后再签发。</p>
      </section>
      <section v-if="published" class="panel">
        <h2>领读人拿到的走法</h2>
        <p>签发于 {{ rowTime(published.at) }} · {{ published.scenario }}。各条走法以签发时的断句和留时为准，之后原稿改动不影响本版。</p>
        <p class="signed-note">{{ published.note }}</p>
        <div class="path-grid">
          <PathCard v-for="(path, index) in published.paths" :key="path.id"
            :title="'走法 ' + (index + 1)" :duration="path.duration" :limit="Number(published.parameters.limit)"
            :stops="path.stops" :choices="path.choices" />
        </div>
      </section>
    </div>
  </main>
</template>
