import { getUserAgent } from './userAgent'

/**
 * Modrinth API v2 client.
 *
 * Lives in the main process: the renderer's CSP sets connect-src 'none', and
 * keeping network access here means the UI can only reach the endpoints we
 * expose over IPC.
 *
 * The search API needs no key. CurseForge's does, so CurseForge stays
 * URL-only - packwiz resolves those directly.
 */

const API = 'https://api.modrinth.com/v2'
const TIMEOUT = 15_000

async function request(pathAndQuery) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT)
  try {
    const res = await fetch(`${API}${pathAndQuery}`, {
      headers: { 'User-Agent': getUserAgent(), Accept: 'application/json' },
      signal: controller.signal
    })

    if (res.status === 429) {
      return {
        ok: false,
        error: 'Modrinth is rate limiting requests. Wait a moment and try again.'
      }
    }
    if (!res.ok) {
      return { ok: false, error: `Modrinth returned HTTP ${res.status}.` }
    }
    return { ok: true, data: await res.json() }
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, error: 'The request to Modrinth timed out.' }
    }
    return { ok: false, error: `Could not reach Modrinth: ${err.message}` }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * What Modrinth calls each kind of content the app manages.
 */
const MODRINTH_TYPES = {
  mod: 'mod',
  resourcepack: 'resourcepack',
  shaderpack: 'shader'
}

/**
 * Version "loaders" for content that does not follow the pack's mod loader.
 * Modrinth tags resource packs with Minecraft itself and shaders with the
 * shader loader they need, so filtering them by "fabric" matches nothing.
 * These mirror packwiz's own folder rules: it files canvas and vanilla (core)
 * shaders as resource packs, and iris and optifine shaders as shader packs.
 */
const FIXED_LOADERS = {
  resourcepack: ['minecraft', 'canvas', 'vanilla'],
  shaderpack: ['iris', 'optifine']
}

// Every loader that is not a mod loader, in packwiz's own order.
const NON_MOD_LOADERS = ['canvas', 'iris', 'optifine', 'vanilla', 'minecraft']

/**
 * The version loaders to accept for a kind of content in a pack using
 * `loader`, or null for no filter. Quilt loads Fabric mods, so a Quilt pack
 * accepts both; the other mod loaders are kept strict because their
 * cross-compatibility is partial at best.
 */
export function loadersFor(kind = 'mod', loader = null) {
  if (FIXED_LOADERS[kind]) return FIXED_LOADERS[kind]
  // A dependency can be any kind of project, so it is looked up the way
  // packwiz looks everything up: the pack's own loaders plus every non-mod one.
  if (kind === 'any') return [...(loadersFor('mod', loader) || []), ...NON_MOD_LOADERS]
  if (!loader) return null
  return loader === 'quilt' ? ['quilt', 'fabric'] : [loader]
}

/** Search facets for a kind of content. Outer entries are ANDed, inner ORed. */
export function searchFacets(kind = 'mod', { mcVersion, loader } = {}) {
  const facets = [[`project_type:${MODRINTH_TYPES[kind] || 'mod'}`]]
  if (mcVersion) facets.push([`versions:${mcVersion}`])
  // Resource packs carry no loader category worth filtering on. Shaders do,
  // and only the ones packwiz files as shader packs belong in that folder.
  if (kind !== 'resourcepack') {
    const loaders = loadersFor(kind, loader)
    if (loaders) facets.push(loaders.map((l) => `categories:${l}`))
  }
  return facets
}

export async function search(
  query,
  { kind = 'mod', mcVersion, loader, limit = 20, offset = 0, index = 'relevance' } = {}
) {
  const facets = searchFacets(kind, { mcVersion, loader })

  const params = new URLSearchParams({
    query: query || '',
    limit: String(limit),
    offset: String(offset),
    index,
    facets: JSON.stringify(facets)
  })

  const res = await request(`/search?${params.toString()}`)
  if (!res.ok) return res

  return {
    ok: true,
    data: {
      totalHits: res.data.total_hits,
      hits: (res.data.hits || []).map((h) => ({
        projectId: h.project_id,
        slug: h.slug,
        title: h.title,
        description: h.description,
        author: h.author,
        downloads: h.downloads,
        iconUrl: h.icon_url || null,
        categories: h.display_categories || [],
        clientSide: h.client_side,
        serverSide: h.server_side
      }))
    }
  }
}

/** Versions of one project that match the pack, newest first. */
export async function versions(projectId, { mcVersion, loader, kind = 'mod' } = {}) {
  const params = new URLSearchParams()
  if (mcVersion) params.set('game_versions', JSON.stringify([mcVersion]))
  const loaders = loadersFor(kind, loader)
  if (loaders) params.set('loaders', JSON.stringify(loaders))

  const qs = params.toString()
  const res = await request(
    `/project/${encodeURIComponent(projectId)}/version${qs ? `?${qs}` : ''}`
  )
  if (!res.ok) return res

  const list = (res.data || [])
    .map((v) => ({
      id: v.id,
      versionNumber: v.version_number,
      name: v.name,
      type: v.version_type,
      datePublished: v.date_published,
      filename: v.files?.find((f) => f.primary)?.filename || v.files?.[0]?.filename || null
    }))
    // The API already returns newest first, but do not rely on it.
    .sort((a, b) => new Date(b.datePublished) - new Date(a.datePublished))

  return { ok: true, data: list }
}

/** Full metadata for several projects in one request. */
export async function projects(ids) {
  if (!ids.length) return { ok: true, data: [] }
  const res = await request(`/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`)
  if (!res.ok) return res
  return {
    ok: true,
    data: (res.data || []).map((p) => ({
      projectId: p.id,
      slug: p.slug,
      title: p.title,
      description: p.description,
      iconUrl: p.icon_url || null,
      projectType: p.project_type || null
    }))
  }
}

async function getVersion(versionId) {
  return request(`/version/${encodeURIComponent(versionId)}`)
}

/** The version that would be installed: an explicit pick, or the newest match. */
async function resolveVersionObject(projectId, versionId, filter) {
  if (versionId) {
    const res = await getVersion(versionId)
    return res.ok ? res.data : null
  }
  const res = await versions(projectId, filter)
  if (!res.ok || res.data.length === 0) return null
  const full = await getVersion(res.data[0].id)
  return full.ok ? full.data : null
}

/**
 * Required dependencies that are not already in the pack, resolved
 * transitively.
 *
 * This is ADVISORY ONLY. packwiz resolves and installs dependencies itself, so
 * it stays the single source of truth for what actually lands on disk; this
 * exists so the UI can tell the user what an "Add" is about to pull in, rather
 * than silently installing extra mods because we pass -y.
 */
export async function requiredDependencies(
  projectId,
  versionId,
  { mcVersion, loader, kind = 'mod', installedProjectIds = [], maxDepth = 3, maxResults = 25 } = {}
) {
  // The root is whatever kind is being added. What it depends on can be any
  // kind - a resource pack can need another resource pack, or a mod - so those
  // are looked up across every loader, as packwiz does.
  const rootFilter = { mcVersion, loader, kind }
  const filter = { mcVersion, loader, kind: 'any' }
  const seen = new Set([projectId, ...installedProjectIds])
  const found = []

  let frontier = [{ projectId, versionId }]

  for (let depth = 0; depth <= maxDepth && frontier.length > 0; depth++) {
    const next = []

    for (const node of frontier) {
      if (found.length >= maxResults) break

      const version = await resolveVersionObject(
        node.projectId,
        node.versionId,
        depth === 0 ? rootFilter : filter
      )
      if (!version) {
        // Failing to read the ROOT project's version means we cannot say
        // anything about its dependencies. Reporting "none" there would be a
        // silent under-report, so surface it and let the caller warn instead.
        if (depth === 0) {
          return {
            ok: false,
            error: `Could not read version information for this project (${node.projectId}).`
          }
        }
        continue
      }

      for (const dep of version.dependencies || []) {
        if (dep.dependency_type !== 'required') continue

        // A dependency may name a version rather than a project.
        let depProjectId = dep.project_id
        if (!depProjectId && dep.version_id) {
          const dv = await getVersion(dep.version_id)
          depProjectId = dv.ok ? dv.data.project_id : null
        }
        if (!depProjectId || seen.has(depProjectId)) continue

        seen.add(depProjectId)
        // requiredBy is what pulled it in, so the UI can show which
        // dependencies come along with which.
        found.push({
          projectId: depProjectId,
          versionId: dep.version_id || null,
          requiredBy: node.projectId
        })
        next.push({ projectId: depProjectId, versionId: dep.version_id || null })
      }
    }

    frontier = next
  }

  if (found.length === 0) return { ok: true, data: [] }

  const meta = await projects(found.map((f) => f.projectId))
  if (!meta.ok) return meta

  const byId = new Map(meta.data.map((m) => [m.projectId, m]))
  return {
    ok: true,
    data: found.map((f) => ({
      ...f,
      ...(byId.get(f.projectId) || {
        slug: f.projectId,
        title: f.projectId,
        iconUrl: null,
        projectType: null
      })
    }))
  }
}

// Modrinth's page path for each project type. Anything unknown goes through
// /project/, which Modrinth redirects to the right place.
const PAGE_PATHS = new Set(['mod', 'resourcepack', 'shader', 'datapack', 'modpack', 'plugin'])

/** Everything the preview panel needs about a single project. */
export async function project(idOrSlug) {
  const res = await request(`/project/${encodeURIComponent(idOrSlug)}`)
  if (!res.ok) return res

  const p = res.data
  const pagePath = PAGE_PATHS.has(p.project_type) ? p.project_type : 'project'
  return {
    ok: true,
    data: {
      projectId: p.id,
      projectType: p.project_type || null,
      slug: p.slug,
      title: p.title,
      description: p.description,
      // Raw Markdown mixed with author-supplied HTML. It is rendered as a
      // restricted subset in the renderer - never as raw HTML.
      body: p.body || '',
      iconUrl: p.icon_url || null,
      categories: p.categories || [],
      clientSide: p.client_side,
      serverSide: p.server_side,
      downloads: p.downloads,
      followers: p.followers,
      updated: p.updated,
      published: p.published,
      license: p.license ? { id: p.license.id, name: p.license.name, url: p.license.url } : null,
      links: {
        page: `https://modrinth.com/${pagePath}/${p.slug}`,
        source: p.source_url || null,
        issues: p.issues_url || null,
        wiki: p.wiki_url || null,
        discord: p.discord_url || null
      },
      // Gallery images are always served from Modrinth's own CDN, which the
      // page's CSP already allows.
      gallery: (p.gallery || [])
        .slice()
        .sort((a, b) => (a.ordering ?? 0) - (b.ordering ?? 0))
        .map((g) => ({
          url: g.url,
          rawUrl: g.raw_url || g.url,
          title: g.title || '',
          description: g.description || '',
          featured: !!g.featured
        }))
    }
  }
}
