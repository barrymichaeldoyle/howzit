import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import Purchases, { type PurchasesPackage } from 'react-native-purchases'

// Metro inlines EXPO_PUBLIC_ values only when read by their full name.
const KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? ''

/** Off until the key is set, and on Android until it has a store listing. */
const purchasesOn = Platform.OS === 'ios' && KEY !== ''

let signedInAs: string | null = null

/**
 * Tells the store who is signed in. The profile id is the customer id, so
 * the purchase webhook knows whose plan to change.
 */
export function usePurchaseIdentity(profileId: string | undefined) {
  useEffect(() => {
    if (!purchasesOn || profileId === undefined || signedInAs === profileId) {
      return
    }
    if (signedInAs === null) {
      Purchases.configure({ apiKey: KEY, appUserID: profileId })
    } else {
      void Purchases.logIn(profileId).catch(() => {})
    }
    signedInAs = profileId
  }, [profileId])
}

export type Offer = {
  period: 'yearly' | 'monthly'
  // The price in the person's own currency, as the store formats it.
  price: string
  package: PurchasesPackage
}

/** Whether this build can sell Plus at all. */
export const purchasesAvailable = purchasesOn

async function fetchOffers(): Promise<Offer[]> {
  try {
    const { current } = await Purchases.getOfferings()
    const found: Offer[] = []
    for (const period of ['yearly', 'monthly'] as const) {
      const item = period === 'yearly' ? current?.annual : current?.monthly
      if (item !== null && item !== undefined) {
        found.push({ period, price: item.product.priceString, package: item })
      }
    }
    return found
  } catch {
    return []
  }
}

/**
 * What can be bought. `offers` is `undefined` while loading, and empty when
 * buying is off or the store did not answer. `retry` asks the store again.
 */
export function useOffers(): {
  offers: Offer[] | undefined
  retry: () => void
} {
  const [offers, setOffers] = useState<Offer[] | undefined>(
    purchasesOn ? undefined : [],
  )
  useEffect(() => {
    if (!purchasesOn) {
      return
    }
    let live = true
    const load = async () => {
      const found = await fetchOffers()
      if (live) {
        setOffers(found)
      }
    }
    void load()
    return () => {
      live = false
    }
  }, [])
  const retry = () => {
    setOffers(undefined)
    void fetchOffers().then(setOffers)
  }
  return { offers, retry }
}

function cancelled(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'userCancelled' in error &&
    error.userCancelled === true
  )
}

/**
 * Buys an offer. Resolves to false when the person backed out. The plan
 * itself changes when the store tells the server, a moment later.
 */
export async function buy(offer: Offer): Promise<boolean> {
  try {
    await Purchases.purchasePackage(offer.package)
    return true
  } catch (error) {
    if (cancelled(error)) {
      return false
    }
    throw error
  }
}

/** Brings back a subscription bought before, say on another phone. */
export async function restore(): Promise<boolean> {
  const info = await Purchases.restorePurchases()
  return Object.keys(info.entitlements.active).length > 0
}
