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

  it('matches a Cloud /jira/browse link to a site saved at the origin root', () => {
    const parsed = parseJiraIssueUrl('https://acme.atlassian.net/jira/browse/ENG-42')
    if (parsed === null) {
      throw new Error('expected a parsed Cloud issue URL')
    }
    expect(parsed).toEqual({
      issueKey: 'ENG-42',
      origin: 'https://acme.atlassian.net',
      sitePath: ''
    })
    expect(getMatchingJiraSites(parsed, [cloudSite])).toEqual([cloudSite])
    expect(parseJiraIssueUrl('https://Acme.Atlassian.net/JIRA/browse/eng-42')).toEqual({
      issueKey: 'ENG-42',
      origin: 'https://acme.atlassian.net',
      sitePath: ''
    })
    expect(parseJiraIssueUrl('https://acme.jira.com/jira/browse/ENG-42/')).toEqual({
      issueKey: 'ENG-42',
      origin: 'https://acme.jira.com',
      sitePath: ''
    })
    expect(parseJiraIssueUrl('https://jira.example.com/jira/browse/ENG-42')).toEqual({
      issueKey: 'ENG-42',
      origin: 'https://jira.example.com',
      sitePath: '/jira'
    })
    const serverSite: JiraSite = {
      ...cloudSite,
      id: 'server-1',
      siteUrl: 'https://jira.example.com/jira'
    }
    const serverParsed = parseJiraIssueUrl('https://jira.example.com/jira/browse/ENG-42')
    if (serverParsed === null) {
      throw new Error('expected a parsed Server issue URL')
    }
    expect(getMatchingJiraSites(serverParsed, [serverSite])).toEqual([serverSite])
  })

  it('matches either Cloud link form when the saved site URL includes /jira', () => {
    const site: JiraSite = { ...cloudSite, siteUrl: 'https://acme.atlassian.net/jira' }
    const fromUi = parseJiraIssueUrl('https://acme.atlassian.net/jira/browse/ENG-42')
    const fromApi = parseJiraIssueUrl('https://acme.atlassian.net/browse/ENG-42')
    if (fromUi === null || fromApi === null) {
      throw new Error('expected parsed Cloud issue URLs')
    }
    expect(getMatchingJiraSites(fromUi, [site])).toEqual([site])
    expect(getMatchingJiraSites(fromApi, [site])).toEqual([site])
  })
})
