// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HomeBrandWatermark } from '../src/client/home-watermark/HomeBrandWatermark.tsx'

afterEach(cleanup)

describe('home brand watermark', () => {
  it('paints one decorative static mark before its content on the blank home', () => {
    const view = render(<HomeBrandWatermark hero><p>content</p></HomeBrandWatermark>)
    const watermark = view.container.querySelector('[data-home-brand]')
    expect(watermark?.getAttribute('aria-hidden')).toBe('true')
    expect(watermark?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 240 240')
    expect(watermark?.nextElementSibling?.textContent).toBe('content')
    expect(view.container.querySelector('canvas')).toBeNull()
    expect(view.container.querySelector('animate')).toBeNull()
  })

  it('wraps its content without decoration outside the blank home', () => {
    const view = render(<HomeBrandWatermark hero={false}><p>content</p></HomeBrandWatermark>)
    expect(view.container.querySelector('[data-home-brand]')).toBeNull()
    expect(view.getByText('content')).toBeTruthy()
  })
})
