import { useEffect, useState } from 'react'

import {
  APPROVAL_CLOCK_INTERVAL,
} from '../approvals.constants'

export function useApprovalClock(): number {
  const [now, setNow] = useState(
    () => Date.now(),
  )

  useEffect(() => {
    const intervalId = window.setInterval(
      () => {
        setNow(Date.now())
      },
      APPROVAL_CLOCK_INTERVAL,
    )

    return () => {
      window.clearInterval(intervalId)
    }
  }, [])

  return now
}
