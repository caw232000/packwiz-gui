import * as TOML from '@iarna/toml'
import { OPTION_DESCRIPTION_MAX } from '../shared/contentSources'

/**
 * Edits to a .pw.toml that packwiz has no command for: the [option] table and
 * the side a file installs on.
 *
 * The edits are textual rather than a TOML re-serialisation, because
 * @iarna/toml would reformat the whole file and every change would show up in
 * git as a rewrite. Values are written the way packwiz's own encoder writes
 * them, so a later packwiz update or pin leaves the file unchanged.
 *
 * Every edit is checked by re-parsing the result: the intended value must have
 * changed and nothing else, or the edit is refused rather than guessed at.
 */

// A table header line, [name] or [[name]], optionally followed by a comment.
const TABLE_HEADER = /^\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?$/

export const SIDES = ['both', 'client', 'server']

const CANNOT_EDIT =
  'This file is laid out in a way the app cannot edit safely. Change it by hand, then run packwiz refresh.'

/** The option state of parsed .pw.toml data, or null when the file is not optional. */
export function readModOption(data) {
  const option = data?.option
  if (!option || option.optional !== true) return null
  return {
    optional: true,
    default: option.default === true,
    description: typeof option.description === 'string' ? option.description : ''
  }
}

// One line of plain text: installers show the description in a short list.
function cleanDescription(value) {
  const text = Array.from(typeof value === 'string' ? value : '', (ch) => {
    const code = ch.charCodeAt(0)
    return code < 32 || code === 127 ? ' ' : ch
  }).join('')
  return text.replace(/\s+/g, ' ').trim().slice(0, OPTION_DESCRIPTION_MAX).trimEnd()
}

function without(data, key) {
  const copy = { ...data }
  delete copy[key]
  return copy
}

function parseOrThrow(text) {
  try {
    return TOML.parse(text)
  } catch {
    throw new Error('This file is not valid TOML, so it cannot be changed.')
  }
}

/** Throw unless `result` differs from `before` in `key` alone, ending at `wanted`. */
function verify(result, before, key, wanted) {
  let after = null
  try {
    after = TOML.parse(result)
  } catch {
    throw new Error(CANNOT_EDIT)
  }
  if (
    JSON.stringify(without(after, key)) !== JSON.stringify(without(before, key)) ||
    JSON.stringify(after[key]) !== JSON.stringify(wanted)
  ) {
    throw new Error(CANNOT_EDIT)
  }
  return result
}

const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n')

/**
 * Return `text` with its [option] table set to `option`, or removed when
 * `option.optional` is false.
 */
export function setModOption(text, option = {}) {
  const optional = option.optional === true
  const description = optional ? cleanDescription(option.description) : ''
  const enabledByDefault = optional && option.default === true

  const before = parseOrThrow(text)
  const kept = []
  let inOption = false
  for (const line of text.split(/\r?\n/)) {
    const header = TABLE_HEADER.exec(line)
    if (header) inOption = header[1] === 'option' || header[1].startsWith('option.')
    if (!inOption) kept.push(line)
  }
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept.pop()

  const wanted = optional ? { optional: true } : undefined
  if (optional) {
    kept.push('', '[option]', 'optional = true')
    // packwiz omits empty values, so these only appear when set.
    if (description) {
      kept.push(`description = ${JSON.stringify(description)}`)
      wanted.description = description
    }
    if (enabledByDefault) {
      kept.push('default = true')
      wanted.default = true
    }
  }

  // The line filter cannot see dotted keys (option.optional = true) or a table
  // header inside a multi-line string, so the result is checked before use.
  return verify(kept.join(eolOf(text)) + eolOf(text), before, 'option', wanted)
}

/**
 * Return `text` with its top-level `side` key set to `side`, which decides
 * whether a file installs on clients, servers or both.
 */
export function setModSide(text, side) {
  if (!SIDES.includes(side)) throw new Error(`"${side}" is not a side packwiz understands.`)

  const before = parseOrThrow(text)
  const lines = text.split(/\r?\n/)
  const replacement = `side = ${JSON.stringify(side)}`

  // Only the keys above the first table header belong to the file itself; a
  // "side" key inside [download] or [update] is someone else's.
  let firstTable = lines.length
  for (let i = 0; i < lines.length; i++) {
    if (TABLE_HEADER.test(lines[i])) {
      firstTable = i
      break
    }
  }

  let done = false
  for (let i = 0; i < firstTable; i++) {
    if (/^\s*side\s*=/.test(lines[i])) {
      lines[i] = replacement
      done = true
      break
    }
  }

  if (!done) {
    // packwiz writes name, filename, then side.
    let at = 0
    for (let i = 0; i < firstTable; i++) {
      if (/^\s*(filename|name)\s*=/.test(lines[i])) at = i + 1
    }
    lines.splice(at, 0, replacement)
  }

  // split() leaves a trailing empty entry for a file ending in a newline, so
  // the join puts that newline back.
  return verify(lines.join(eolOf(text)), before, 'side', side)
}
