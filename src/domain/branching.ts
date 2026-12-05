import type {
  BranchOption, Item, Parameters, PublishedPath, PublishedRehearsal,
  RehearsedChoice, RehearsedPath, RehearsedStop,
} from '../core/types'
import { clampNumber, planParagraph } from './analysis'

export const PATH_LIMIT = 32

function hash(text: string) {
  let value = 5381
  for (let index = 0; index < text.length; index += 1) value = ((value << 5) + value + text.charCodeAt(index)) >>> 0
  return value.toString(36)
}

// 段落版本只看原稿文字（含竖线意群分组）：文字或分组规则一变，版本即变。
export function versionOf(item: Item) {
  return hash(String(item.values.text ?? ''))
}

export function orderedItems(items: Item[]) {
  return [...items].sort((a, b) => Number(a.values.order) - Number(b.values.order) || a.name.localeCompare(b.name, 'zh-CN'))
}

// 走法结构指纹：页序和分支接法任一调整，整份排演都需要重排。
export function graphStamp(items: Item[], options: BranchOption[]) {
  const order = orderedItems(items).map(item => item.id).join(',')
  const edges = options.map(option => [option.from, option.to, option.label, option.response].join('~')).sort().join(',')
  return hash(order + '|' + edges)
}

type Edge = { option: string; to: string; label: string; response: number }

function edgesFor(item: Item, sorted: Item[], options: BranchOption[]): Edge[] {
  const explicit = options.filter(option => option.from === item.id)
  if (explicit.length) {
    return explicit.map(option => ({
      option: option.id, to: option.to, label: option.label,
      response: clampNumber(option.response, 0, 0, 60),
    }))
  }
  const index = sorted.findIndex(row => row.id === item.id)
  const next = sorted[index + 1]
  return next ? [{ option: '', to: next.id, label: '', response: 0 }] : []
}

// 同一段原稿在一场排演里只断句一次，几条走法共用时断句必然相同。
export function planShared<T>(items: Item[], parameters: Parameters, apply: (plan: ReturnType<typeof planParagraph>, item: Item) => T) {
  const plans = new Map<string, ReturnType<typeof planParagraph>>()
  return (id: string): T | undefined => {
    const item = items.find(row => row.id === id)
    if (!item) return undefined
    let plan = plans.get(id)
    if (!plan) {
      plan = planParagraph(item, parameters)
      plans.set(id, plan)
    }
    return apply(plan, item)
  }
}

export function enumeratePaths(
  items: Item[], options: BranchOption[], parameters: Parameters, start: string, ending: string,
): { paths: RehearsedPath[]; truncated: boolean } {
  const byId = new Map(items.map(item => [item.id, item]))
  const sorted = orderedItems(items)
  const limit = clampNumber(parameters.limit, 150, 30, 900)
  const planOf = planShared(items, parameters, plan => plan)
  const nameOf = (id: string) => byId.get(id)?.name ?? '已删除段落'
  const paths: RehearsedPath[] = []
  let truncated = false

  function finish(stops: RehearsedStop[], choices: RehearsedChoice[], duration: number, problem: RehearsedPath['problem']) {
    if (paths.length >= PATH_LIMIT) {
      truncated = true
      return
    }
    paths.push({ id: 'P' + (paths.length + 1), stops, choices, duration, problem })
  }

  function walk(currentId: string, ancestors: RehearsedStop[], choices: RehearsedChoice[], arrived: number) {
    if (truncated) return
    const item = byId.get(currentId)
    if (!item) {
      finish(ancestors, choices, arrived, { kind: 'stuck', at: currentId, detail: '走不通：接法指向的段落已被删除' })
      return
    }
    const stop: RehearsedStop = { item: currentId, version: versionOf(item) }
    const chain = [...ancestors, stop]
    const total = arrived + (planOf(currentId)?.duration ?? 0)
    if (total > limit) {
      finish(chain, choices, total, { kind: 'timeout', at: currentId, detail: `超时：读到「${item.name}」时累计 ${total.toFixed(1)} 秒，超过约定 ${limit} 秒` })
      return
    }
    if (currentId === ending) {
      finish(chain, choices, total, null)
      return
    }
    const edges = edgesFor(item, sorted, options)
    if (!edges.length) {
      finish(chain, choices, total, { kind: 'stuck', at: currentId, detail: `走不通：「${item.name}」不是结尾，也没有后续接法` })
      return
    }
    for (const edge of edges) {
      const choice: RehearsedChoice = { option: edge.option, from: currentId, to: edge.to, label: edge.label, response: edge.response }
      if (chain.some(stop => stop.item === edge.to)) {
        finish([...chain, { item: edge.to, version: byId.get(edge.to) ? versionOf(byId.get(edge.to)!) : '' }], [...choices, choice], total + edge.response, {
          kind: 'loop', at: edge.to,
          detail: `绕回：选项「${edge.label || '顺序接下段'}」从「${item.name}」绕回「${nameOf(edge.to)}」，形成回环`,
        })
        continue
      }
      walk(edge.to, chain, [...choices, choice], total + edge.response)
    }
  }

  walk(start, [], [], 0)
  return { paths, truncated }
}

// 排演后原稿有改动时，只有经过改动段的走法失效，其余照用。
export function changedStops(path: RehearsedPath, items: Item[]) {
  const byId = new Map(items.map(item => [item.id, item]))
  return path.stops.filter(stop => {
    const item = byId.get(stop.item)
    return !item || versionOf(item) !== stop.version
  })
}

export function buildPublished(rehearsal: { id: string; scenario: string; parameters: Parameters; start: string; ending: string; paths: RehearsedPath[] }, items: Item[], note: string): PublishedRehearsal {
  const byId = new Map(items.map(item => [item.id, item]))
  const planOf = planShared(items, rehearsal.parameters, plan => plan)
  const paths: PublishedPath[] = rehearsal.paths.map(path => ({
    id: path.id,
    choices: path.choices.map(choice => ({ ...choice })),
    duration: path.duration,
    stops: path.stops.map(stop => {
      const item = byId.get(stop.item)!
      const plan = planOf(stop.item)!
      return { item: stop.item, name: item.name, lines: [...plan.lines], duration: plan.duration }
    }),
  }))
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    note: note.trim(),
    scenario: rehearsal.scenario,
    parameters: { ...rehearsal.parameters },
    start: rehearsal.start,
    ending: rehearsal.ending,
    paths,
  }
}
