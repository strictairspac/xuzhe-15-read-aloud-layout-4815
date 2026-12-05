<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { changedStops, graphStamp, orderedItems, planShared } from '../domain/branching'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import PathCard from '../components/PathCard.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const run = computed(() => app.state.runs[0])
function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  const selected = app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected)
}

const editable = computed(() => app.state.role === 'operator')
const ordered = computed(() => orderedItems(app.state.items))
const nameOf = (id: string) => app.state.items.find(item => item.id === id)?.name ?? '已删除段落'

const option = ref({ from: '', to: '', label: '', response: 3 })
const branchError = ref('')
function addOption() {
  branchError.value = workspace.connect({
    from: option.value.from || ordered.value[0]?.id || '',
    to: option.value.to || ordered.value[0]?.id || '',
    label: option.value.label,
    response: option.value.response,
  })
  if (!branchError.value) option.value = { ...option.value, label: '' }
}

const startPick = ref('')
const endPick = ref('')
const startId = computed({
  get: () => ordered.value.some(item => item.id === startPick.value) ? startPick.value : (ordered.value[0]?.id ?? ''),
  set: value => { startPick.value = value },
})
const endId = computed({
  get: () => ordered.value.some(item => item.id === endPick.value) ? endPick.value : (ordered.value.at(-1)?.id ?? ''),
  set: value => { endPick.value = value },
})
const rehearsalError = ref('')
function submitRehearsal() {
  rehearsalError.value = workspace.rehearse({ ...values.value }, scenarios[scenarioIndex.value].name, startId.value, endId.value)
}

const rehearsal = computed(() => app.state.rehearsal)
const stale = computed(() => !!rehearsal.value && rehearsal.value.graphStamp !== graphStamp(app.state.items, app.state.options))
const problemText = { timeout: '超时', loop: '绕回', stuck: '走不通' } as const
const pathViews = computed(() => {
  const current = rehearsal.value
  if (!current) return []
  const planOf = planShared(app.state.items, current.parameters, plan => plan)
  return current.paths.map(path => {
    const changed = changedStops(path, app.state.items)
    const invalid = !path.problem && changed.length > 0
    const status = path.problem
      ? { tone: 'warn' as const, text: problemText[path.problem.kind] }
      : invalid ? { tone: 'warn' as const, text: '已失效' } : { tone: 'good' as const, text: '可行' }
    const note = path.problem?.detail
      ?? (invalid ? `经过的「${changed.map(stop => nameOf(stop.item)).join('」「')}」在排演后已改动，这条走法失效，请重新排演。` : undefined)
    const stops = path.stops.map(stop => ({
      name: nameOf(stop.item),
      lines: planOf(stop.item)?.lines ?? [],
      duration: planOf(stop.item)?.duration ?? 0,
    }))
    return { path, status, note, invalid, stops, choices: path.choices }
  })
})
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果；也可以把原稿段落接成分支并排演每条走法。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
        </fieldset>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>
      <ResultPanel v-if="run" :result="run.result" />
      <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
    </div>

    <div class="work-grid rehearsal-grid">
      <section class="panel">
        <h2>分支接法</h2>
        <p>孩子听到提问时会选故事怎么接：给提问段添加选项，每个选项单独留接话时间；未设选项的段落按页序顺接下一段。</p>
        <ul class="branch-list">
          <li v-for="edge in app.state.options" :key="edge.id">
            <span>「{{ nameOf(edge.from) }}」的选项「{{ edge.label }}」→「{{ nameOf(edge.to) }}」</span>
            <small>留 {{ edge.response }} 秒</small>
            <AppButton v-if="editable" class="small-button" :aria-label="'移除接法 ' + edge.label" @click="branchError = workspace.disconnect(edge.id)">移除</AppButton>
          </li>
          <li v-if="!app.state.options.length" class="muted">还没有分支，全部段落按页序顺接。</li>
        </ul>
        <form v-if="editable" class="branch-form" novalidate @submit.prevent="addOption">
          <label class="field"><span>从段落</span>
            <select v-model="option.from"><option v-for="item in ordered" :key="item.id" :value="item.id">{{ item.name }}</option></select>
          </label>
          <label class="field"><span>选项说法</span><input v-model="option.label" placeholder="孩子可以这样说" /></label>
          <label class="field"><span>接到段落</span>
            <select v-model="option.to"><option v-for="item in ordered" :key="item.id" :value="item.id">{{ item.name }}</option></select>
          </label>
          <label class="field"><span>接话时间<small>秒</small></span>
            <input v-model.number="option.response" type="number" min="0" max="60" step="0.5" />
          </label>
          <AppButton primary type="submit">添加接法</AppButton>
        </form>
        <p v-if="branchError" class="feedback" role="alert">{{ branchError }}</p>
      </section>
      <section class="panel">
        <h2>走法排演</h2>
        <p>沿分支枚举从起始段到结尾段的每条走法；几条走法共用一段时断句相同。每条走法都要在约定时长内读到同一个结尾，超时、绕回去或走不通会指出卡在哪。</p>
        <div class="form-grid compact">
          <label class="field"><span>起始段落</span>
            <select v-model="startId"><option v-for="item in ordered" :key="item.id" :value="item.id">{{ item.name }}</option></select>
          </label>
          <label class="field"><span>结尾段落</span>
            <select v-model="endId"><option v-for="item in ordered" :key="item.id" :value="item.id">{{ item.name }}</option></select>
          </label>
        </div>
        <p><small>使用上方演算参数：行宽 {{ values.width }} 字 · {{ values.speed }} 字/分钟 · 换气 {{ values.breath }} 秒 · 约定走法时长 {{ values.limit }} 秒</small></p>
        <div class="actions">
          <AppButton primary :disabled="app.state.role === 'reader'" @click="submitRehearsal">排演走法</AppButton>
          <RouterLink v-if="rehearsal" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="rehearsalError" class="feedback" role="alert">{{ rehearsalError }}</p>
      </section>
    </div>

    <section v-if="rehearsal" class="panel paths-panel">
      <div class="actions">
        <h2>排演走法</h2>
        <StatusPill v-if="stale" tone="warn">页序或分支已调整，请重新排演</StatusPill>
        <StatusPill v-else tone="neutral">{{ rowTime(rehearsal.at) }} · {{ rehearsal.scenario }}</StatusPill>
      </div>
      <p v-if="rehearsal.truncated" class="feedback">走法过多，仅校验前 32 条，请简化分支后重新排演。</p>
      <div class="path-grid">
        <PathCard v-for="(view, index) in pathViews" :key="view.path.id"
          :title="'走法 ' + (index + 1)" :duration="view.path.duration" :limit="Number(rehearsal.parameters.limit)"
          :status="view.status" :note="view.note" :detail="!view.invalid" :stops="view.stops" :choices="view.choices" />
      </div>
    </section>
  </main>
</template>
