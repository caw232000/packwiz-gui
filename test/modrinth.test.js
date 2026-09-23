import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  search,
  versions,
  projects,
  project,
  requiredDependencies,
  loadersFor,
  searchFacets
} from '../src/main/modrinth.js'
import { getUserAgent } from '../src/main/userAgent.js'

afterEach(() => vi.unstubAllGlobals())

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body
})

/** Route stubbed requests by URL path; anything unmatched is a 404. */
function stubApi(routes) {
  const calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, opts = {}) => {
      calls.push({ url: String(url), headers: opts.headers })
      const parsed = new URL(url)
      for (const [pattern, handler] of routes) {
        const match = parsed.pathname.match(pattern)
        if (match) return handler(match, parsed)
      }
      return json(404, { error: 'not_found' })
    })
  )
  return calls
}

const facetsOf = (call) => JSON.parse(new URL(call.url).searchParams.get('facets'))

describe('search', () => {
  const hit = {
    project_id: 'AANobbMI',
    slug: 'sodium',
    title: 'Sodium',
    description: 'fast',
    author: 'jelly',
    downloads: 5,
    icon_url: null,
    display_categories: ['optimization'],
    client_side: 'required',
    server_side: 'unsupported'
  }
  const searchRoute = [/^\/v2\/search$/, () => json(200, { total_hits: 1, hits: [hit] })]

  it("filters to the pack's Minecraft version and loader", async () => {
    const calls = stubApi([searchRoute])
    const res = await search('sodium', { mcVersion: '1.20.1', loader: 'fabric' })

    expect(res.ok).toBe(true)
    expect(res.data.hits[0]).toMatchObject({
      projectId: 'AANobbMI',
      slug: 'sodium',
      author: 'jelly'
    })
    expect(facetsOf(calls[0])).toEqual([
      ['project_type:mod'],
      ['versions:1.20.1'],
      ['categories:fabric']
    ])
  })

  it('lets Quilt packs see Fabric mods', async () => {
    const calls = stubApi([searchRoute])
    await search('x', { mcVersion: '1.20.1', loader: 'quilt' })
    expect(facetsOf(calls[0])[2]).toEqual(['categories:quilt', 'categories:fabric'])
  })

  it('keeps other loaders strict', async () => {
    const calls = stubApi([searchRoute])
    await search('x', { mcVersion: '1.20.1', loader: 'neoforge' })
    expect(facetsOf(calls[0])[2]).toEqual(['categories:neoforge'])
  })

  it('omits filters the pack does not define', async () => {
    const calls = stubApi([searchRoute])
    await search('x', {})
    expect(facetsOf(calls[0])).toEqual([['project_type:mod']])
  })

  it('identifies itself with the configured User-Agent', async () => {
    const calls = stubApi([searchRoute])
    await search('x', {})
    expect(calls[0].headers['User-Agent']).toBe(getUserAgent())
  })
})

describe('request failures', () => {
  it('explains rate limiting', async () => {
    stubApi([[/./, () => json(429, {})]])
    expect((await search('x')).error).toMatch(/rate limiting/)
  })

  it('reports other HTTP errors', async () => {
    stubApi([[/./, () => json(500, {})]])
    expect((await search('x')).error).toBe('Modrinth returned HTTP 500.')
  })

  it('reports network failures without throwing', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('ENOTFOUND')
    })
    expect((await search('x')).error).toMatch(/Could not reach Modrinth/)
  })

  it('reports timeouts', async () => {
    vi.stubGlobal('fetch', async () => {
      const err = new Error('aborted')
      err.name = 'AbortError'
      throw err
    })
    expect((await search('x')).error).toMatch(/timed out/)
  })
})

describe('versions', () => {
  const version = (id, date, extra = {}) => ({
    id,
    version_number: id,
    name: id,
    version_type: 'release',
    date_published: date,
    files: [],
    ...extra
  })

  it('returns newest first even when the API does not', async () => {
    stubApi([
      [
        /^\/v2\/project\/[^/]+\/version$/,
        () =>
          json(200, [
            version('old', '2024-01-01T00:00:00Z'),
            version('new', '2026-01-01T00:00:00Z'),
            version('mid', '2025-01-01T00:00:00Z')
          ])
      ]
    ])
    const res = await versions('p', {})
    expect(res.data.map((v) => v.id)).toEqual(['new', 'mid', 'old'])
  })

  it("reports the primary file's name", async () => {
    stubApi([
      [
        /^\/v2\/project\/[^/]+\/version$/,
        () =>
          json(200, [
            version('v', '2026-01-01T00:00:00Z', {
              files: [
                { filename: 'mod-sources.jar', primary: false },
                { filename: 'mod.jar', primary: true }
              ]
            })
          ])
      ]
    ])
    expect((await versions('p', {})).data[0].filename).toBe('mod.jar')
  })

  it('asks for Fabric builds too on Quilt packs', async () => {
    const calls = stubApi([[/^\/v2\/project\/[^/]+\/version$/, () => json(200, [])]])
    await versions('p', { mcVersion: '1.20.1', loader: 'quilt' })
    const params = new URL(calls[0].url).searchParams
    expect(JSON.parse(params.get('loaders'))).toEqual(['quilt', 'fabric'])
    expect(JSON.parse(params.get('game_versions'))).toEqual(['1.20.1'])
  })
})

describe('content kinds', () => {
  const loadersOf = (call) => JSON.parse(new URL(call.url).searchParams.get('loaders'))

  it("follows the pack's mod loader for mods only", () => {
    expect(loadersFor('mod', 'fabric')).toEqual(['fabric'])
    expect(loadersFor('mod', 'quilt')).toEqual(['quilt', 'fabric'])
    expect(loadersFor('mod', null)).toBeNull()
    // Resource packs and shaders never match a mod loader: Modrinth returns
    // no versions at all for Faithful when asked for "fabric".
    expect(loadersFor('resourcepack', 'fabric')).toEqual(['minecraft', 'canvas', 'vanilla'])
    expect(loadersFor('shaderpack', 'forge')).toEqual(['iris', 'optifine'])
  })

  it('searches the right project type with the right filters', () => {
    const ctx = { mcVersion: '1.21.1', loader: 'fabric' }
    expect(searchFacets('resourcepack', ctx)).toEqual([
      ['project_type:resourcepack'],
      ['versions:1.21.1']
    ])
    expect(searchFacets('shaderpack', ctx)).toEqual([
      ['project_type:shader'],
      ['versions:1.21.1'],
      ['categories:iris', 'categories:optifine']
    ])
    expect(searchFacets('mod', ctx)).toEqual([
      ['project_type:mod'],
      ['versions:1.21.1'],
      ['categories:fabric']
    ])
  })

  it('passes the kind through search', async () => {
    const calls = stubApi([[/^\/v2\/search$/, () => json(200, { total_hits: 0, hits: [] })]])
    await search('faithful', { kind: 'resourcepack', mcVersion: '1.21.1', loader: 'fabric' })
    expect(facetsOf(calls[0])[0]).toEqual(['project_type:resourcepack'])
  })

  it('asks for resource pack and shader versions by their own loaders', async () => {
    const calls = stubApi([[/^\/v2\/project\/[^/]+\/version$/, () => json(200, [])]])
    await versions('faithful-32x', { mcVersion: '1.21.1', loader: 'fabric', kind: 'resourcepack' })
    await versions('complementary', { mcVersion: '1.21.1', loader: 'fabric', kind: 'shaderpack' })
    expect(loadersOf(calls[0])).toEqual(['minecraft', 'canvas', 'vanilla'])
    expect(loadersOf(calls[1])).toEqual(['iris', 'optifine'])
  })

  it("filters a shader's own versions by shader loader, and its dependencies by any loader", async () => {
    const calls = stubApi([
      [
        /^\/v2\/project\/([^/]+)\/version$/,
        (m) =>
          json(
            200,
            m[1] === 'S'
              ? [{ id: 's1', version_number: '1', date_published: '2026-01-01T00:00:00Z' }]
              : []
          )
      ],
      [
        /^\/v2\/version\/s1$/,
        () => json(200, { dependencies: [{ project_id: 'M', dependency_type: 'required' }] })
      ],
      [/^\/v2\/projects$/, () => json(200, [{ id: 'M', slug: 'm', title: 'M' }])]
    ])

    const res = await requiredDependencies('S', null, {
      mcVersion: '1.21.1',
      loader: 'fabric',
      kind: 'shaderpack'
    })

    expect(res.ok).toBe(true)
    const versionCalls = calls.filter((c) => /\/version$/.test(new URL(c.url).pathname))
    expect(loadersOf(versionCalls[0])).toEqual(['iris', 'optifine'])
    // A dependency could be a mod or another resource pack, so it is looked up
    // the way packwiz does: the pack's loader plus every non-mod loader.
    expect(loadersOf(versionCalls[1])).toEqual([
      'fabric',
      'canvas',
      'iris',
      'optifine',
      'vanilla',
      'minecraft'
    ])
  })

  it('links to the page for the project type', async () => {
    const route = (type) => [
      /^\/v2\/project\/[^/]+$/,
      () => json(200, { id: 'x', slug: 'faithful-32x', project_type: type })
    ]
    stubApi([route('resourcepack')])
    expect((await project('x')).data.links.page).toBe(
      'https://modrinth.com/resourcepack/faithful-32x'
    )
    stubApi([route('shader')])
    expect((await project('x')).data.links.page).toBe('https://modrinth.com/shader/faithful-32x')
    stubApi([route('something-new')])
    expect((await project('x')).data.links.page).toBe('https://modrinth.com/project/faithful-32x')
  })
})

describe('projects', () => {
  it('does not make a request for an empty list', async () => {
    const calls = stubApi([])
    expect(await projects([])).toEqual({ ok: true, data: [] })
    expect(calls).toHaveLength(0)
  })
})

describe('requiredDependencies', () => {
  // A small dependency graph:
  //   A requires B, requires D (named only by version id), optionally wants C
  //   B requires E, and requires A (a cycle back to the root)
  //   E requires B (a duplicate)
  const graph = {
    A: [
      { project_id: 'B', dependency_type: 'required' },
      { project_id: 'C', dependency_type: 'optional' },
      { project_id: null, version_id: 'vD', dependency_type: 'required' }
    ],
    B: [
      { project_id: 'E', dependency_type: 'required' },
      { project_id: 'A', dependency_type: 'required' }
    ],
    D: [],
    E: [{ project_id: 'B', dependency_type: 'required' }]
  }

  function stubGraph() {
    return stubApi([
      [
        /^\/v2\/project\/([^/]+)\/version$/,
        ([, id]) =>
          graph[id]
            ? json(200, [
                {
                  id: `v${id}`,
                  version_number: '1.0.0',
                  name: id,
                  version_type: 'release',
                  date_published: '2026-01-01T00:00:00Z',
                  files: []
                }
              ])
            : json(404, {})
      ],
      [
        /^\/v2\/version\/v([^/]+)$/,
        ([, id]) =>
          graph[id]
            ? json(200, { id: `v${id}`, project_id: id, dependencies: graph[id] })
            : json(404, {})
      ],
      [
        /^\/v2\/projects$/,
        (_, url) =>
          json(
            200,
            JSON.parse(url.searchParams.get('ids')).map((id) => ({
              id,
              slug: id.toLowerCase(),
              title: `Project ${id}`,
              description: '',
              icon_url: null
            }))
          )
      ]
    ])
  }

  it('finds required dependencies transitively, once each', async () => {
    stubGraph()
    const res = await requiredDependencies('A', null, {})
    expect(res.ok).toBe(true)
    expect(res.data.map((d) => d.projectId)).toEqual(['B', 'D', 'E'])
  })

  it('records what pulled each dependency in', async () => {
    stubGraph()
    const res = await requiredDependencies('A', null, {})
    const by = Object.fromEntries(res.data.map((d) => [d.projectId, d.requiredBy]))
    expect(by).toEqual({ B: 'A', D: 'A', E: 'B' })
  })

  it('skips optional dependencies and never lists the root', async () => {
    stubGraph()
    const ids = (await requiredDependencies('A', null, {})).data.map((d) => d.projectId)
    expect(ids).not.toContain('C')
    expect(ids).not.toContain('A')
  })

  it('resolves a dependency named only by version id', async () => {
    stubGraph()
    const d = (await requiredDependencies('A', null, {})).data.find((x) => x.projectId === 'D')
    expect(d).toMatchObject({ versionId: 'vD', slug: 'd', title: 'Project D' })
  })

  it('does not offer, or descend into, what is already installed', async () => {
    stubGraph()
    const res = await requiredDependencies('A', null, { installedProjectIds: ['B'] })
    expect(res.data.map((d) => d.projectId)).toEqual(['D'])
  })

  it('uses an explicitly chosen root version', async () => {
    const calls = stubGraph()
    await requiredDependencies('A', 'vA', {})
    expect(calls.some((c) => c.url.includes('/project/A/version'))).toBe(false)
  })

  it('reports a root it cannot read instead of claiming there are no dependencies', async () => {
    stubGraph()
    const res = await requiredDependencies('Z', null, {})
    expect(res.ok).toBe(false)
    expect(res.error).toMatch(/Could not read version information/)
  })
})
