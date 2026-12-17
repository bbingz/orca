// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MonacoMarkdownAnnotationOverlay } from '../../markdown-source-tools/monaco/MonacoMarkdownAnnotationOverlay'
import { RichMarkdownAnnotationOverlay } from './RichMarkdownAnnotationOverlay'
import type { RichMarkdownAnnotationTarget } from './rich-markdown-review-annotations'

afterEach(cleanup)

function createPopover(selectedText: string): RichMarkdownAnnotationTarget {
  return {
    lineNumber: 4,
    from: 10,
    to: 10 + selectedText.length,
    selectedText,
    top: 120,
    buttonTop: 96
  }
}

describe('RichMarkdownAnnotationOverlay quote preview', () => {
  it('renders the normalized selected passage under the Selected text heading', () => {
    const { container } = render(
      <RichMarkdownAnnotationOverlay
        target={null}
        popover={createPopover('  First line\n  second   line  ')}
        markdownSourceLineOffset={0}
        onOpenPopover={vi.fn()}
        onCancelPopover={vi.fn()}
        onSubmit={vi.fn(async () => {})}
      />
    )

    expect(screen.getByText('Selected text')).not.toBeNull()
    expect(container.querySelector('.orca-diff-comment-quote-text')?.textContent).toBe(
      'First line second line'
    )
  })

  it('truncates long selected passages to match the review card quote limit', () => {
    const longSelection = 'Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu'
    const { container } = render(
      <RichMarkdownAnnotationOverlay
        target={null}
        popover={createPopover(longSelection)}
        markdownSourceLineOffset={0}
        onOpenPopover={vi.fn()}
        onCancelPopover={vi.fn()}
        onSubmit={vi.fn(async () => {})}
      />
    )

    expect(container.querySelector('.orca-diff-comment-quote-text')?.textContent).toBe(
      'Alpha beta gamma delta epsilon zeta eta theta iota kappa...'
    )
  })

  it('omits the quote container when the selection is whitespace-only', () => {
    const { container } = render(
      <RichMarkdownAnnotationOverlay
        target={null}
        popover={createPopover('   \n\t  ')}
        markdownSourceLineOffset={0}
        onOpenPopover={vi.fn()}
        onCancelPopover={vi.fn()}
        onSubmit={vi.fn(async () => {})}
      />
    )

    expect(screen.getByText('Selected text')).not.toBeNull()
    expect(container.querySelector('.orca-diff-comment-quote')).toBeNull()
  })

  it('preserves line-numbered DiffCommentPopover without a quote in Monaco source mode', () => {
    const { container } = render(
      <MonacoMarkdownAnnotationOverlay
        shouldShowMarkdownAnnotations={true}
        commentPopover={{ lineNumber: 4, top: 80, selectedText: 'source text' }}
        setCommentPopover={vi.fn()}
        selectionAnnotationTarget={null}
        setSelectionAnnotationTarget={vi.fn()}
        onSubmitMarkdownComment={vi.fn(async () => {})}
      />
    )

    expect(screen.getByText('Line 4')).not.toBeNull()
    expect(container.querySelector('.orca-diff-comment-quote')).toBeNull()
  })
})
