interface DiffLine {
  kind: 'context' | 'added' | 'removed' | 'hunk' | 'meta'
  text: string
  oldLine?: number
  newLine?: number
}

interface DiffFile {
  path: string
  previousPath?: string
  added: number
  removed: number
  lines: DiffLine[]
}

const pathEscapes: Record<string, string> = {
  a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r',
}

function decodePath(value: string) {
  const [path] = value.split('\t', 1)
  if (!path.startsWith('"') || !path.endsWith('"')) return path
  return path.slice(1, -1).replace(/(?:\\[0-7]{3})+|\\./g, (escape) => {
    if (escape.length === 2) return pathEscapes[escape[1]] ?? escape[1]
    const bytes = escape.slice(1).split('\\').map((octal) => parseInt(octal, 8))
    return new TextDecoder().decode(Uint8Array.from(bytes))
  })
}

export function parseCommitDiff(patch: string): DiffFile[] {
  const files: DiffFile[] = []
  let file: DiffFile | undefined
  let oldLine = 0
  let newLine = 0
  let inHunk = false

  for (const line of patch.replace(/\n$/, '').split('\n')) {
    if (line.startsWith('diff --git ')) {
      const paths = line.slice('diff --git '.length)
      const unchangedPath = paths.match(/^a\/(.*) b\/\1$/)?.[1]
      const destination = paths.match(/^(?:"(?:[^"\\]|\\.)*"|a\/.*?) ("(?:[^"\\]|\\.)*"|b\/.*)$/)?.[1]
      const path = unchangedPath ?? (destination ? decodePath(destination).slice(2) : paths)
      file = { path, added: 0, removed: 0, lines: [] }
      files.push(file)
      inHunk = false
      continue
    }
    if (!file) continue

    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      inHunk = true
      file.lines.push({ kind: 'hunk', text: line })
      continue
    }

    if (inHunk) {
      const text = line.slice(1).replace(/\r$/, '')
      switch (line[0]) {
        case '+':
          file.added++
          file.lines.push({ kind: 'added', newLine: newLine++, text })
          continue
        case '-':
          file.removed++
          file.lines.push({ kind: 'removed', oldLine: oldLine++, text })
          continue
        case ' ':
          file.lines.push({ kind: 'context', oldLine: oldLine++, newLine: newLine++, text })
          continue
      }
    } else if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      const path = decodePath(line.slice(4))
      if (path !== '/dev/null') file.path = path.slice(2)
      continue
    } else if (line.startsWith('rename from ') || line.startsWith('copy from ')) {
      file.previousPath = decodePath(line.slice(line.indexOf(' from ') + 6))
      continue
    } else if (line.startsWith('rename to ') || line.startsWith('copy to ')) {
      file.path = decodePath(line.slice(line.indexOf(' to ') + 4))
      continue
    } else if (line.startsWith('index ')) {
      continue
    }

    if (line) file.lines.push({ kind: 'meta', text: line })
  }

  return files
}
