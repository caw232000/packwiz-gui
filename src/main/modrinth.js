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
 * Loader names as Modrinth categorises them. Quilt loads Fabric mods, so a
 * Quilt pack should see both; the other loaders are kept strict because their
 * cross-compatibility is partial at best.
 */
function loaderFacet(loader) {
  if (!loader) return null
  if (loader === 'quilt') return ['categories:quilt', 'categories:fabric']
  return [`categories:${loader}`]
}

export async function search(
  query,
  { mcVersion, loader, limit = 20, offset = 0, index = 'relevance' } = {}
) {
  // Outer array entries are ANDed, inner entries are ORed.
  const facets = [['project_type:mod']]
  if (mcVersion) facets.push([`versions:${mcVersion}`])
  const lf = loaderFacet(loader)
  if (lf) facets.push(lf)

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
export async function versions(projectId, { mcVersion, loader } = {}) {
  const params = new URLSearchParams()
  if (mcVersion) params.set('game_versions', JSON.stringify([mcVersion]))
  if (loader) {
    params.set('loaders', JSON.stringify(loader === 'quilt' ? ['quilt', 'fabric'] : [loader]))
  }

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
      iconUrl: p.icon_url || null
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
  { mcVersion, loader, installedProjectIds = [], maxDepth = 3, maxResults = 25 } = {}
) {
  const filter = { mcVersion, loader }
  const seen = new Set([projectId, ...installedProjectIds])
  const found = []

  let frontier = [{ projectId, versionId }]

  for (let depth = 0; depth <= maxDepth && frontier.length > 0; depth++) {
    const next = []

    for (const node of frontier) {
      if (found.length >= maxResults) break

      const version = await resolveVersionObject(node.projectId, node.versionId, filter)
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
        found.push({ projectId: depProjectId, versionId: dep.version_id || null })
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
      ...(byId.get(f.projectId) || { slug: f.projectId, title: f.projectId, iconUrl: null })
    }))
  }
}

/** Everything the preview panel needs about a single project. */
export async function project(idOrSlug) {
  const res = await request(`/project/${encodeURIComponent(idOrSlug)}`)
  if (!res.ok) return res

  const p = res.data
  return {
    ok: true,
    data: {
      projectId: p.id,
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
        page: `https://modrinth.com/mod/${p.slug}`,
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
