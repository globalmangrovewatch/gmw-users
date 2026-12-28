// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const SRC = join(__dirname, '../../../src')

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [path] : []
  })

// A colour utility with a hex value, such as text-[#333333D9] or hover:bg-[#009b93]/30.
const HEX_COLOR_CLASS = /[\w-]+-\[#[0-9a-f]{3,8}\]/gi

describe('theme colours', () => {
  // Colours live in the @theme block of styles/globals.css, so a shade is changed in one place
  // and every use of it shows up in a search for its name.
  it('uses theme colours instead of hex values in class names', () => {
    const offenders = sourceFiles(SRC).flatMap((file) =>
      (readFileSync(file, 'utf8').match(HEX_COLOR_CLASS) ?? []).map(
        (match) => `${relative(SRC, file)}: ${match}`
      )
    )

    expect(offenders).toEqual([])
  })
})
