import { fields, seedOptions, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { buildPublished, changedStops, enumeratePaths, graphStamp } from '../domain/branching'
import { readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { BranchOption, Item, Parameters, Rehearsal, Role, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? {
    items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator',
    options: structuredClone(seedOptions), rehearsal: null, published: null,
  }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    connect(source: Omit<BranchOption, 'id'>) {
      if (current.role !== 'operator') return '当前身份仅可查看分支设置。'
      const option = { ...source, label: source.label.trim(), response: Number(source.response) }
      if (!option.label) return '请填写选项说法。'
      if (!current.items.some(item => item.id === option.from) || !current.items.some(item => item.id === option.to)) return '请选择要衔接的段落。'
      if (option.from === option.to) return '选项不能直接接回本段，请换一段。'
      if (!Number.isFinite(option.response) || option.response < 0 || option.response > 60) return '接话时间需在 0 到 60 秒之间。'
      if (current.options.some(existing => existing.from === option.from && existing.to === option.to && existing.label === option.label)) return '这个接法已经存在。'
      return commit({ ...current, options: [...current.options, { ...option, id: crypto.randomUUID() }] })
    },
    disconnect(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看分支设置。'
      return commit({ ...current, options: current.options.filter(option => option.id !== id) })
    },
    rehearse(parameters: Parameters, scenario: string, start: string, ending: string) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const error = validateFields(controls, parameters)
      if (error) return error
      if (!current.items.length) return '请先录入故事段落。'
      if (!current.items.some(item => item.id === start)) return '请选择起始段落。'
      if (!current.items.some(item => item.id === ending)) return '请选择结尾段落。'
      try {
        const { paths, truncated } = enumeratePaths(current.items, current.options, parameters, start, ending)
        if (!paths.length) return '没有可排演的走法，请检查段落和分支接法。'
        const rehearsal: Rehearsal = {
          id: crypto.randomUUID(), at: new Date().toISOString(), scenario, parameters: { ...parameters },
          start, ending, graphStamp: graphStamp(current.items, current.options), truncated, paths,
        }
        return commit({ ...current, rehearsal })
      } catch {
        return '排演未完成，请检查段落和分支设置。'
      }
    },
    publish(note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const rehearsal = current.rehearsal
      if (!rehearsal) return '请先在排演页面生成走法。'
      if (rehearsal.truncated) return '签发失败：走法过多未能全部校验，请简化分支后重新排演。已保留上一版签发。'
      if (rehearsal.graphStamp !== graphStamp(current.items, current.options)) return '签发失败：页序或分支在排演后已调整，请重新排演。已保留上一版签发。'
      const byId = new Map(current.items.map(item => [item.id, item]))
      for (const [index, path] of rehearsal.paths.entries()) {
        if (path.problem) return `签发失败：走法 ${index + 1} ${path.problem.detail}。已保留上一版签发。`
        const changed = changedStops(path, current.items)
        if (changed.length) {
          const name = byId.get(changed[0].item)?.name ?? '已删除段落'
          return `签发失败：走法 ${index + 1} 经过的「${name}」在排演后已改动，请重新排演。已保留上一版签发。`
        }
      }
      return commit({ ...current, published: buildPublished(rehearsal, current.items, note) })
    },
  }
}

export const workspace = createWorkspace()
