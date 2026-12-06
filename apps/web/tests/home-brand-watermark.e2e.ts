/** Keyless real-profile checks for the default official-home brand watermark and native input isolation. */
import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { launchWebScaffold, watchConsole, type WebScaffold } from './scaffold.ts'
import { ZH_BROWSER_LOCALE } from './support.ts'

describe('official home brand watermark in the default web profile', () => {
  let scaffold: WebScaffold
  let browser: Browser
  let page: Page
  let consoleState: ReturnType<typeof watchConsole>

  beforeAll(async () => {
    scaffold = await launchWebScaffold({ firstUse: true })
    browser = await chromium.launch()
    page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: ZH_BROWSER_LOCALE })
    consoleState = watchConsole(page)
    await page.goto(scaffold.authenticatedUrl)
    await page.locator('[data-home-brand]').waitFor()
    await page.locator('[data-composer-input]').waitFor()
  }, 120_000)

  afterAll(async () => {
    try {
      await browser?.close()
    } finally {
      await scaffold?.close()
    }
  })

  it('shows one decorative, non-interactive mark between the home background and its content', async () => {
    const facts = await page.locator('[data-home-brand]').evaluate(node => ({
      count: document.querySelectorAll('[data-home-brand]').length,
      hiddenFromAssistiveTech: node.getAttribute('aria-hidden'),
      pointerEvents: getComputedStyle(node).pointerEvents,
      opacity: getComputedStyle(node).opacity,
      zIndex: getComputedStyle(node).zIndex,
      viewBox: node.querySelector('svg')?.getAttribute('viewBox') ?? null,
    }))
    expect(facts).toEqual({
      count: 1,
      hiddenFromAssistiveTech: 'true',
      pointerEvents: 'none',
      opacity: '0.12',
      zIndex: '-1',
      viewBox: '0 0 240 240',
    })
    // The negative z-index resolves in the nearest ancestor that establishes a stacking context, which must be the
    // home Conversation root that paints the background.
    const order = await page.locator('[data-home-brand]').evaluate((node) => {
      const stacking = (element: Element): boolean => {
        const style = getComputedStyle(element)
        return style.isolation === 'isolate' || (style.zIndex !== 'auto' && style.position !== 'static')
          || style.transform !== 'none' || style.opacity !== '1' || style.filter !== 'none'
      }
      let context: Element | null = node.parentElement
      while (context !== null && context !== document.documentElement && !stacking(context)) context = context.parentElement
      if (context === null || context === document.documentElement) return { found: false }
      return {
        found: true,
        conversationPhase: context.getAttribute('data-phase'),
        isolation: getComputedStyle(context).isolation,
        paintsBackground: getComputedStyle(context).backgroundColor !== 'rgba(0, 0, 0, 0)',
      }
    })
    expect(order).toEqual({
      found: true, conversationPhase: 'hero', isolation: 'isolate', paintsBackground: true,
    })
    expect(consoleState.pageErrors).toEqual([])
    expect(consoleState.warnings).toEqual([])
  })

  it('keeps native draft editing independent of the decoration', async () => {
    const input = page.locator('[data-composer-input]')
    await input.fill('保留这个试用草稿')
    await input.click()
    await page.waitForTimeout(300)
    expect(await input.innerText()).toBe('保留这个试用草稿')
    await input.press('ControlOrMeta+A')
    await input.press('Backspace')
  })

  it('adapts to the theme and fits a narrow home', async () => {
    const settings = scaffold.ctx.get('settings')!
    const watermark = page.locator('[data-home-brand]')
    await settings.update('ui-theme', { preference: 'light' })
    await expect.poll(() => page.locator('body').getAttribute('data-ds-dark-theme')).toBeNull()
    const lightInk = await watermark.evaluate(node => getComputedStyle(node).color)
    try {
      await settings.update('ui-theme', { preference: 'dark' })
      await expect.poll(() => page.locator('body').getAttribute('data-ds-dark-theme')).toBe('')
      await expect.poll(() => watermark.evaluate(node => getComputedStyle(node).color)).not.toBe(lightInk)
      await page.setViewportSize({ width: 390, height: 844 })
      const box = (await watermark.locator('svg').boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(390)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    } finally {
      await page.setViewportSize({ width: 1440, height: 960 })
      await settings.update('ui-theme', { preference: 'light' })
    }
  })

  it('loads from the default composition without a separately enabled bundle', async () => {
    await page.reload()
    await page.locator('[data-home-brand]').waitFor()
    const facts = await page.locator('[data-home-brand]').evaluate(node => ({
      count: document.querySelectorAll('[data-home-brand]').length,
      hiddenFromAssistiveTech: node.getAttribute('aria-hidden'),
      pointerEvents: getComputedStyle(node).pointerEvents,
      nativeComposer: document.querySelectorAll('[data-composer-seat]').length,
      scrollInChildrenOutlet: node.parentElement?.querySelector(
        ':scope > [data-slot-children="conversation.hero.frame"] > [data-conversation-scroll]',
      ) != null,
    }))
    expect(facts).toEqual({
      count: 1,
      hiddenFromAssistiveTech: 'true',
      pointerEvents: 'none',
      nativeComposer: 1,
      scrollInChildrenOutlet: true,
    })
    expect(consoleState.pageErrors).toEqual([])
    expect(consoleState.warnings).toEqual([])
  })
})
