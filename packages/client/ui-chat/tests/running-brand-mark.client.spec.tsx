// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { RunningBrandMark } from '../src/client/chat/RunningBrandMark.tsx'

afterEach(cleanup)

describe('RunningBrandMark', () => {
  it('renders the decorative brand mark without animation or inline styles', () => {
    const view = render(<RunningBrandMark />)
    const icon = view.container.firstElementChild!
    expect(icon.tagName).toBe('SPAN')
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.childElementCount).toBe(1)
    const svg = icon.querySelector('svg')!
    expect(icon.firstElementChild).toBe(svg)
    expect(svg.getAttribute('viewBox')).toBe('0 0 240 240')
    expect(svg.querySelectorAll('circle')).toHaveLength(1)
    expect(svg.querySelectorAll('path')).toHaveLength(3)
    expect(svg.querySelectorAll('rect')).toHaveLength(1)
    expect(view.container.querySelector('animate')).toBeNull()
    expect(view.container.querySelector('[style]')).toBeNull()
  })
})
