import { describe, expect, it } from 'vitest'
import type { JiraSite } from './jira-types'
import { getMatchingJiraSites, parseJiraIssueUrl } from './jira-issue-url'

const cloudSite: JiraSite = {
  id: 'site-1',
  siteUrl: 'https://acme.atlassian.net',
  email: 'dev@acme.example',
  displayName: 'Acme',
  accountId: 'acct-1'
}

describe('parseJiraIssueUrl', () => {
  it('reads an issue link that ends in a slash', () => {
    expect(parseJiraIssueUrl('https://acme.atlassian.net/browse/ENG-42/')).toEqual({
      issueKey: 'ENG-42',
      origin: 'https://acme.atlassian.net',
      sitePath: ''
    })
  })

  it('matches a Cloud /jira/browse link to the saved site, preferring an exact /jira path', () => {
    const parsed = parseJiraIssueUrl('https://acme.atlassian.net/jira/browse/ENG-42')
    if (parsed === null) {
      throw new Error('expected a parsed Cloud issue URL')
    }
    expect(parsed.sitePath).toBe('/jira')
    expect(getMatchingJiraSites(parsed, [cloudSite])).toEqual([cloudSite])
    const prefixed: JiraSite = {
      ...cloudSite,
      id: 'prefixed',
      siteUrl: 'https://acme.atlassian.net/jira'
    }
    expect(getMatchingJiraSites(parsed, [prefixed])).toEqual([prefixed])
    expect(getMatchingJiraSites(parsed, [cloudSite, prefixed])).toEqual([prefixed])
    const fromApi = parseJiraIssueUrl('https://acme.atlassian.net/browse/ENG-42')
    if (fromApi === null) {
      throw new Error('expected a root browse URL')
    }
    expect(getMatchingJiraSites(fromApi, [prefixed])).toEqual([prefixed])
    expect(getMatchingJiraSites(fromApi, [cloudSite, prefixed])).toEqual([cloudSite])
    const upper = parseJiraIssueUrl('https://Acme.Atlassian.net/JIRA/browse/eng-42')
    if (upper === null) {
      throw new Error('expected an uppercase Cloud issue URL')
    }
    expect(getMatchingJiraSites(upper, [cloudSite])).toEqual([cloudSite])
    const jiraCom = parseJiraIssueUrl('https://acme.jira.com/jira/browse/ENG-42/')
    if (jiraCom === null) {
      throw new Error('expected a jira.com issue URL')
    }
    const jiraComSite: JiraSite = { ...cloudSite, id: 'jira-com', siteUrl: 'https://acme.jira.com' }
    expect(getMatchingJiraSites(jiraCom, [jiraComSite])).toEqual([jiraComSite])
    const serverParsed = parseJiraIssueUrl('https://jira.example.com/jira/browse/ENG-42')
    if (serverParsed === null) {
      throw new Error('expected a parsed Server issue URL')
    }
    const serverSite: JiraSite = {
      ...cloudSite,
      id: 'server-1',
      siteUrl: 'https://jira.example.com/jira'
    }
    const serverRoot: JiraSite = {
      ...cloudSite,
      id: 'server-root',
      siteUrl: 'https://jira.example.com'
    }
    expect(getMatchingJiraSites(serverParsed, [serverSite])).toEqual([serverSite])
    expect(getMatchingJiraSites(serverParsed, [serverRoot])).toEqual([])
  })
})
