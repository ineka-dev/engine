import type { KeyName } from '../src'
import ts from 'typescript'
import { describe, expect, expectTypeOf, it } from 'vitest'

const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  lib: ['lib.esnext.d.ts'],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  skipLibCheck: true,
  types: [],
}

/** Checks some code against the types that are published for a file, which are not always the ones of its source. */
function checkPublished(source: string, code: string): string[] {
  const files = new Map<string, string>()
  const program = ts.createProgram([source], { ...OPTIONS, declaration: true, emitDeclarationOnly: true })
  program.emit(undefined, (name, text) => files.set(name, text))

  const user = source.replace(/\w+\.ts$/, 'user.ts')
  files.set(user, code)
  const host = ts.createCompilerHost(OPTIONS)
  const { fileExists, getSourceFile } = host
  // The source would be found before its types.
  host.fileExists = name => files.has(name) || (name !== source && fileExists(name))
  host.getSourceFile = (name, options) => files.has(name) ? ts.createSourceFile(name, files.get(name)!, options) : getSourceFile(name, options)
  return ts.getPreEmitDiagnostics(ts.createProgram([user], OPTIONS, host)).map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'))
}

describe('the type of a key name', () => {
  it('has the digits as text', () => {
    expectTypeOf<'1' | 'W' | 'NUMPAD_0'>().toExtend<KeyName>()
    expectTypeOf<'11'>().not.toExtend<KeyName>()
  })

  it('has them in the published types too, where they are also numbers', () => {
    expect(checkPublished(new URL('../src/keys.ts', import.meta.url).pathname, `
      import type { KeyName } from './keys'
      import { KEYS } from './keys'
      export const names: KeyName[] = ['1', 1, 'W', 'NUMPAD_0']
      export const codes: string[] = names.map(name => KEYS[name])
      // @ts-expect-error There is no such key.
      export const wrong: KeyName = '11'
    `)).toEqual([])
  }, 20_000)
})
