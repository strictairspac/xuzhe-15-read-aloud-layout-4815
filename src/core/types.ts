export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type BranchOption = { id: string; from: string; label: string; to: string; response: number }
export type PathProblem = { kind: 'timeout' | 'loop' | 'stuck'; at: string; detail: string }
export type RehearsedChoice = { option: string; from: string; to: string; label: string; response: number }
export type RehearsedStop = { item: string; version: string }
export type RehearsedPath = { id: string; stops: RehearsedStop[]; choices: RehearsedChoice[]; duration: number; problem: PathProblem | null }
export type Rehearsal = {
  id: string; at: string; scenario: string; parameters: Parameters
  start: string; ending: string; graphStamp: string; truncated: boolean; paths: RehearsedPath[]
}
export type PublishedStop = { item: string; name: string; lines: string[]; duration: number }
export type PublishedPath = { id: string; stops: PublishedStop[]; choices: RehearsedChoice[]; duration: number }
export type PublishedRehearsal = {
  id: string; at: string; note: string; scenario: string; parameters: Parameters
  start: string; ending: string; paths: PublishedPath[]
}

export type State = {
  items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role
  options: BranchOption[]; rehearsal: Rehearsal | null; published: PublishedRehearsal | null
}
