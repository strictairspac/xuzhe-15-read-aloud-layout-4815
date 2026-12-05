import type { Handoff, PublishedRehearsal, Snapshot } from './types'
import { meta } from './workspace'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  const text = JSON.stringify({ workspace: meta.title, run, handoff: handoff ?? null }, null, 2)
  download(meta.slug + '-' + run.id.slice(0, 8) + '.json', text)
}

export function exportPublished(published: PublishedRehearsal) {
  const text = JSON.stringify({ workspace: meta.title, published }, null, 2)
  download(meta.slug + '-paths-' + published.id.slice(0, 8) + '.json', text)
}
