import { describe, expect, it } from 'vitest'
import { withAcpUrlElicitation } from '../requests/acp-url-elicitation'
import { COPILOT_ACP_DIALECT } from './copilot-dialect'

describe('Copilot form elicitation', () => {
  it('advertises form support on the capabilities initialize forwards', () => {
    expect(withAcpUrlElicitation(COPILOT_ACP_DIALECT.clientCapabilities)).toEqual({
      elicitation: { form: {}, url: {} }
    })
  })
})
