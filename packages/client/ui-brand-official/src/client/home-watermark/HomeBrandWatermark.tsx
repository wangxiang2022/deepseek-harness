/** Home frame layer: a decorative static brand watermark below the Conversation content. */
import type { ReactNode } from 'react'
import { FishLogo } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HeroFrameOwnerProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import css from './HomeBrandWatermark.module.css'

/** Frame owner state and the wrapped content. */
export type HomeBrandWatermarkProps = HeroFrameOwnerProps & { children: ReactNode }

/**
 * Wrap the Conversation scroll body; while the home is shown, paint the brand watermark below the Conversation content.
 * @param props - the home state and the wrapped scroll body.
 * @returns a layout-neutral frame around the children.
 */
export function HomeBrandWatermark({ hero, children }: HomeBrandWatermarkProps) {
  return (
    <div className={css.layer}>
      {hero && (
        <span className={css.watermark} data-home-brand="" aria-hidden="true">
          <FishLogo className={css.mark} size={512} />
        </span>
      )}
      {children}
    </div>
  )
}
