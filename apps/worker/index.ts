import type { FeatureApi } from '../../packages/content/index'
// Phase one serves static content only. No scheduled jobs or data collection.
export type Services = Partial<FeatureApi>
export default {
  async fetch() {
    return new Response(null, { status: 404 })
  },
}
