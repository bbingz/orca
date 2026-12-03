import type { JiraIssue, JiraSite } from './jira-types'

export type ParsedJiraIssueUrl = {
  issueKey: string
  origin: string
  sitePath: string
}

export const JIRA_ISSUE_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]*-\d+$/

export function parseJiraIssueUrl(value: string): ParsedJiraIssueUrl | null {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    return null
  }
  const match = url.pathname.match(/^(.*)\/browse\/([^/]+)\/?$/i)
  if (!match || !JIRA_ISSUE_KEY_PATTERN.test(match[2])) {
    return null
  }
  return {
    issueKey: match[2].toUpperCase(),
    origin: url.origin.toLowerCase(),
    sitePath: normalizeSitePath(match[1])
  }
}

export function getMatchingJiraSites(
  parsed: ParsedJiraIssueUrl,
  sites: readonly JiraSite[]
): JiraSite[] {
  const exact = sites.filter((site) => jiraSitePathMatches(site, parsed.origin, parsed.sitePath))
  if (exact.length > 0 || !isCloudJiraUiPrefix(parsed.origin, parsed.sitePath)) {
    return exact
  }
  // The connect dialog stores the Cloud origin. Use it only when nothing was saved at /jira.
  return sites.filter((site) => jiraSitePathMatches(site, parsed.origin, ''))
}

export function isResolvedJiraIssueMatch(
  parsed: ParsedJiraIssueUrl,
  site: JiraSite,
  issue: JiraIssue
): boolean {
  const canonical = parseJiraIssueUrl(issue.url)
  return (
    issue.key.toUpperCase() === parsed.issueKey &&
    issue.siteId === site.id &&
    canonical !== null &&
    canonical.issueKey === parsed.issueKey &&
    getMatchingJiraSites(canonical, [site]).length === 1
  )
}

function getJiraSiteIdentity(
  value: string
): Pick<ParsedJiraIssueUrl, 'origin' | 'sitePath'> | null {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username.length > 0 ||
    url.password.length > 0 ||
    url.search.length > 0 ||
    url.hash.length > 0
  ) {
    return null
  }
  return {
    origin: url.origin.toLowerCase(),
    sitePath: normalizeSitePath(url.pathname)
  }
}

function jiraSitePathMatches(site: JiraSite, origin: string, sitePath: string): boolean {
  const identity = getJiraSiteIdentity(site.siteUrl)
  return identity !== null && identity.origin === origin && identity.sitePath === sitePath
}

function isCloudJiraUiPrefix(origin: string, sitePath: string): boolean {
  if (sitePath.toLowerCase() !== '/jira') {
    return false
  }
  // Same Cloud hosts as resolveJiraAuthType. A Server /jira path is a real context path.
  return /\.(atlassian\.net|jira\.com)$/.test(new URL(origin).hostname)
}

function normalizeSitePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/g, '')
  return trimmed === '/' ? '' : trimmed
}
