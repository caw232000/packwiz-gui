import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseRepo, findPullRequest, createPullRequest } from '../src/main/github.js'

afterEach(() => vi.unstubAllGlobals())

const ARGS = { owner: 'me', repo: 'my-pack', head: 'test', base: 'main', token: 'tok_123' }

/** Stub fetch with responses consumed in order; returns the recorded calls. */
function stubResponses(...responses) {
  const calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, opts = {}) => {
      calls.push({
        url: String(url),
        method: opts.method || 'GET',
        headers: opts.headers,
        body: opts.body
      })
      const [status, body] = responses.shift() || [500, { message: 'no stubbed response' }]
      return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }
    })
  )
  return calls
}

describe('parseRepo', () => {
  it('parses https and ssh remotes', () => {
    expect(parseRepo('https://github.com/me/my-pack.git')).toEqual({ owner: 'me', repo: 'my-pack' })
    expect(parseRepo('git@github.com:me/my-pack.git')).toEqual({ owner: 'me', repo: 'my-pack' })
    expect(parseRepo('https://github.com/me/my-pack')?.repo).toBe('my-pack')
  })

  it('ignores embedded credentials', () => {
    expect(parseRepo('https://oauth2:secret@github.com/me/my-pack.git')).toEqual({
      owner: 'me',
      repo: 'my-pack'
    })
  })

  it('rejects anything that is not a GitHub repository', () => {
    expect(parseRepo('https://gitlab.com/me/my-pack.git')).toBe(null)
    expect(parseRepo('not a url')).toBe(null)
    expect(parseRepo('')).toBe(null)
  })
})

describe('createPullRequest', () => {
  it('checks for an existing PR, then creates one', async () => {
    const calls = stubResponses(
      [200, []],
      [201, { number: 7, html_url: 'https://github.com/me/my-pack/pull/7', title: 'T' }]
    )
    const res = await createPullRequest({ ...ARGS, title: 'T' })

    expect(res).toEqual({
      ok: true,
      data: { number: 7, url: 'https://github.com/me/my-pack/pull/7', title: 'T' }
    })
    expect(calls[0].method).toBe('GET')
    expect(calls[0].url).toContain('head=me%3Atest')
    expect(calls[0].url).toContain('base=main')
    expect(calls[1].method).toBe('POST')
    expect(JSON.parse(calls[1].body)).toMatchObject({ head: 'test', base: 'main', title: 'T' })
    expect(calls[1].headers.Authorization).toBe('Bearer tok_123')
    expect(calls[1].headers['X-GitHub-Api-Version']).toBe('2022-11-28')
    expect(calls[1].headers['User-Agent']).toBeTruthy()
  })

  it('returns an already-open PR without posting a duplicate', async () => {
    const calls = stubResponses([
      200,
      [{ number: 3, html_url: 'https://github.com/me/my-pack/pull/3', title: 'Existing' }]
    ])
    const res = await createPullRequest(ARGS)
    expect(res.ok).toBe(true)
    expect(res.data).toMatchObject({ number: 3, alreadyOpen: true })
    expect(calls).toHaveLength(1)
  })

  it('explains a token without pull request access', async () => {
    stubResponses([200, []], [403, { message: 'Resource not accessible by personal access token' }])
    const res = await createPullRequest(ARGS)
    expect(res.ok).toBe(false)
    expect(res.needsToken).toBe(true)
    expect(res.error).toMatch(/Pull requests: Read and write/)
  })

  it('asks for a new token when it is rejected', async () => {
    stubResponses([200, []], [401, { message: 'Bad credentials' }])
    const res = await createPullRequest(ARGS)
    expect(res.needsToken).toBe(true)
    expect(res.error).toMatch(/expired/)
  })

  it('surfaces a failed lookup instead of posting anyway', async () => {
    const calls = stubResponses([404, { message: 'Not Found' }])
    const res = await createPullRequest(ARGS)
    expect(res.error).toMatch(/private repository/)
    expect(calls).toHaveLength(1)
  })

  it('turns "no commits between" into plain English', async () => {
    stubResponses(
      [200, []],
      [
        422,
        { message: 'Validation Failed', errors: [{ message: 'No commits between main and test' }] }
      ]
    )
    const res = await createPullRequest(ARGS)
    expect(res.error).toBe('There is nothing to merge from "test" into "main".')
  })

  it("keeps GitHub's wording for other validation errors", async () => {
    stubResponses(
      [200, []],
      [422, { message: 'Validation Failed', errors: [{ message: 'head invalid' }] }]
    )
    expect((await createPullRequest(ARGS)).error).toMatch(/head invalid/)
  })

  it('refuses to run without a token', async () => {
    const calls = stubResponses()
    const res = await createPullRequest({ ...ARGS, token: null })
    expect(res.needsToken).toBe(true)
    expect(calls).toHaveLength(0)
  })
})

describe('findPullRequest network failures', () => {
  it('reports an unreachable GitHub without throwing', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('getaddrinfo ENOTFOUND api.github.com')
    })
    expect((await findPullRequest(ARGS)).error).toMatch(/Could not reach GitHub/)
  })

  it('reports a timeout', async () => {
    vi.stubGlobal('fetch', async () => {
      const err = new Error('aborted')
      err.name = 'AbortError'
      throw err
    })
    expect((await findPullRequest(ARGS)).error).toMatch(/timed out/)
  })
})
