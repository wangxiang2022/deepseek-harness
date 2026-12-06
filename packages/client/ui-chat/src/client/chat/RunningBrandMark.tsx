/** Static brand mark for the running Chat status. */
import { FishLogo } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './ChatView.module.css'

/**
 * Render the decorative running icon in the running label's ink.
 * @returns the brand mark sized to the running row.
 */
export function RunningBrandMark() {
  return (
    <span className={css.runningIcon} aria-hidden="true">
      <FishLogo className={css.runningMark} size={14} />
    </span>
  )
}
