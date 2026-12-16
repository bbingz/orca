import { beforeEach, expect, it, vi } from 'vitest'
import { fetchMRFiles } from './mr-file-diffs'
import { glabExecFileAsync } from '../../git/command-runner/hosted-cli/glab-exec-file'

vi.mock('../../git/command-runner/hosted-cli/glab-exec-file', () => ({
  glabExecFileAsync: vi.fn()
}))

function glabFailure(stderr: string, stdout: string): Error {
  return Object.assign(new Error('Command failed: glab api'), { stderr, stdout })
}

const changedFile = {
  old_path: 'src/app.ts',
  new_path: 'src/app.ts',
  diff: '@@ -1 +1 @@\n-old\n+new\n'
}

beforeEach(() => {
  vi.mocked(glabExecFileAsync).mockReset()
})

it('reads the changes route on GitLab before 15.7 and remembers the host', async () => {
  vi.mocked(glabExecFileAsync).mockImplementation(async (args) => {
    if (args.some((arg) => arg.includes('/diffs'))) {
      throw glabFailure('glab: HTTP 404\n', '{"error":"404 Not Found"}')
    }
    return { stdout: JSON.stringify({ changes: [changedFile], overflow: false }), stderr: '' }
  })
  const projectRef = { host: 'gitlab.legacy.example', path: 'team/app' }

  const expected = [{ path: 'src/app.ts', status: 'modified', additions: 1, deletions: 1 }]
  await expect(fetchMRFiles('/repo', projectRef, 7)).resolves.toMatchObject(expected)
  await expect(fetchMRFiles('/repo', projectRef, 8)).resolves.toMatchObject(expected)

  const endpoints = vi.mocked(glabExecFileAsync).mock.calls.map(([args]) => args.at(-1))
  expect(endpoints).toEqual([
    'projects/team%2Fapp/merge_requests/7/diffs?per_page=100',
    'projects/team%2Fapp/merge_requests/7/changes',
    'projects/team%2Fapp/merge_requests/8/changes'
  ])
})

it('retries diffs with per_page=20 when the host rejects 100 and remembers the host', async () => {
  vi.mocked(glabExecFileAsync).mockImplementation(async (args) => {
    const endpoint = args.at(-1) ?? ''
    if (endpoint.includes('diffs?per_page=100')) {
      throw glabFailure(
        'glab: HTTP 400\nper_page does not have a valid value\n',
        '{"error":"per_page does not have a valid value"}'
      )
    }
    if (endpoint.includes('diffs?per_page=20')) {
      return { stdout: JSON.stringify([changedFile]), stderr: '' }
    }
    throw glabFailure('glab: unexpected endpoint\n', '')
  })
  const projectRef = { host: 'gitlab.capped.example', path: 'team/app' }

  const expected = [{ path: 'src/app.ts', status: 'modified', additions: 1, deletions: 1 }]
  await expect(fetchMRFiles('/repo', projectRef, 7)).resolves.toMatchObject(expected)
  await expect(fetchMRFiles('/repo', projectRef, 8)).resolves.toMatchObject(expected)

  const endpoints = vi.mocked(glabExecFileAsync).mock.calls.map(([args]) => args.at(-1))
  expect(endpoints).toEqual([
    'projects/team%2Fapp/merge_requests/7/diffs?per_page=100',
    'projects/team%2Fapp/merge_requests/7/diffs?per_page=20',
    'projects/team%2Fapp/merge_requests/8/diffs?per_page=20'
  ])
})

it('rethrows the original diffs error when the per_page=20 retry also fails', async () => {
  const rejectedHundred = glabFailure(
    'glab: HTTP 400\nper_page does not have a valid value\n',
    '{"error":"per_page does not have a valid value"}'
  )
  vi.mocked(glabExecFileAsync).mockImplementation(async (args) => {
    const endpoint = args.at(-1) ?? ''
    if (endpoint.includes('diffs?per_page=100')) {
      throw rejectedHundred
    }
    throw glabFailure('glab: HTTP 500\n', '{"error":"500"}')
  })

  await expect(
    fetchMRFiles('/repo', { host: 'gitlab.retry-fail.example', path: 'team/app' }, 9)
  ).rejects.toBe(rejectedHundred)
})

it('retries when the per_page rejection body is only on stdout', async () => {
  vi.mocked(glabExecFileAsync).mockImplementation(async (args) => {
    const endpoint = args.at(-1) ?? ''
    if (endpoint.includes('diffs?per_page=100')) {
      throw glabFailure('glab: HTTP 400\n', '{"error":"per_page does not have a valid value"}')
    }
    if (endpoint.includes('diffs?per_page=20')) {
      return { stdout: JSON.stringify([changedFile]), stderr: '' }
    }
    throw glabFailure('glab: unexpected endpoint\n', '')
  })

  await expect(
    fetchMRFiles('/repo', { host: 'gitlab.stdout-body.example', path: 'team/app' }, 11)
  ).resolves.toMatchObject([{ path: 'src/app.ts', status: 'modified', additions: 1, deletions: 1 }])
})

it('does not retry or remember the host on transient diffs failures', async () => {
  const transient = glabFailure('glab: HTTP 500\n', '{"error":"500"}')
  vi.mocked(glabExecFileAsync).mockImplementation(async (args) => {
    const endpoint = args.at(-1) ?? ''
    if (endpoint.includes('diffs?per_page=100')) {
      throw transient
    }
    if (endpoint.includes('diffs?per_page=20')) {
      return { stdout: JSON.stringify([changedFile]), stderr: '' }
    }
    throw glabFailure('glab: unexpected endpoint\n', '')
  })
  const projectRef = { host: 'gitlab.transient.example', path: 'team/app' }

  await expect(fetchMRFiles('/repo', projectRef, 9)).rejects.toBe(transient)
  await expect(fetchMRFiles('/repo', projectRef, 10)).rejects.toBe(transient)

  const endpoints = vi.mocked(glabExecFileAsync).mock.calls.map(([args]) => args.at(-1))
  expect(endpoints).toEqual([
    'projects/team%2Fapp/merge_requests/9/diffs?per_page=100',
    'projects/team%2Fapp/merge_requests/10/diffs?per_page=100'
  ])
})

it('does not treat a 5xx with a per_page body as a rejected page size', async () => {
  const mixed = glabFailure('glab: HTTP 500\n', '{"error":"per_page does not have a valid value"}')
  vi.mocked(glabExecFileAsync).mockImplementation(async (args) => {
    const endpoint = args.at(-1) ?? ''
    if (endpoint.includes('diffs?per_page=100')) {
      throw mixed
    }
    if (endpoint.includes('diffs?per_page=20')) {
      return { stdout: JSON.stringify([changedFile]), stderr: '' }
    }
    throw glabFailure('glab: unexpected endpoint\n', '')
  })
  const projectRef = { host: 'gitlab.mixed-5xx.example', path: 'team/app' }

  await expect(fetchMRFiles('/repo', projectRef, 12)).rejects.toBe(mixed)
  await expect(fetchMRFiles('/repo', projectRef, 13)).rejects.toBe(mixed)

  const endpoints = vi.mocked(glabExecFileAsync).mock.calls.map(([args]) => args.at(-1))
  expect(endpoints).toEqual([
    'projects/team%2Fapp/merge_requests/12/diffs?per_page=100',
    'projects/team%2Fapp/merge_requests/13/diffs?per_page=100'
  ])
})
