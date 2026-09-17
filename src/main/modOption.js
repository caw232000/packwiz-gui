import * as TOML from '@iarna/toml'
import { OPTION_DESCRIPTION_MAX } from '../shared/contentSources'

/**
 * packwiz's optional-file flag: the [option] table in a .pw.toml.
 *
 * packwiz has no command that sets it, so the app edits the file itself. The
 * edit is textual rather than a TOML re-serialisation, because @iarna/toml
 * would reformat the whole file and every toggle would show up in git as a
 * rewrite. The table is written the way packwiz's own encoder writes it, at
 * the end of the file, so a later packwiz update or pin leaves it unchanged.
 */

// A table header line, [name] or [[name]], optionally followed by a comment.
const TABLE_HEADER = /^\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?$/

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

function withoutOption(data) {
  const copy = { ...data }
  delete copy.option
  return copy
}

/**
 * Return `text` with its [option] table set to `option`, or removed when
 * `option.optional` is false. Throws instead of guessing when the file is not
 * valid TOML or is laid out in a way this edit cannot change safely.
 */
export function setModOption(text, option = {}) {
  const optional = option.optional === true
  const description = optional ? cleanDescription(option.description) : ''
  const enabledByDefault = optional && option.default === true

  let before
  try {
    before = TOML.parse(text)
  } catch {
    throw new Error('This file is not valid TOML, so its options cannot be changed.')
  }

  const eol = text.includes('\r\n') ? '\r\n' : '\n'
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
  const result = kept.join(eol) + eol

  // The line filter cannot see dotted keys (option.optional = true) or a table
  // header inside a multi-line string, so confirm the edit changed the option
  // and nothing else before it is written.
  let after = null
  try {
    after = TOML.parse(result)
  } catch {
    /* reported below */
  }
  if (
    !after ||
    JSON.stringify(withoutOption(after)) !== JSON.stringify(withoutOption(before)) ||
    JSON.stringify(after.option) !== JSON.stringify(wanted)
  ) {
    throw new Error(
      'This file is laid out in a way the app cannot edit safely. Change its [option] table by hand, then run packwiz refresh.'
    )
  }

  return result
}
