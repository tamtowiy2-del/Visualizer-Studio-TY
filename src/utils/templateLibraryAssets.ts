/**
 * Centralized local asset registry for the Template Library.
 * All paths resolve strictly to verified local assets in /public/assets/images
 * or /src/assets/images (copied on build by Vite's copy-unbundled-src-assets plugin).
 */
export const TEMPLATE_ASSET_URLS = {
  duskHorizon: "/assets/images/bg_dusk_horizon_1797866388728.jpg",
  vinylStudio: "/assets/images/bg_vinyl_studio_1797866389247.jpg",
  stageSpotlight: "/assets/images/bg_stage_spotlight_1797895192468.jpg",
  rainyWindow: "/assets/images/bg_rainy_window_1797895191138.jpg",
  cosmicNebula: "/assets/images/bg_cosmic_nebula_1797895192669.jpg",
  forestMist: "/assets/images/bg_forest_mist_1797895208356.jpg",
  moonlitOcean: "/assets/images/bg_moonlit_ocean_1797895207926.jpg",
  neonCity: "/assets/images/bg_neon_city_1798074743290.jpg",
  desertSunset: "/assets/images/bg_desert_sunset_1798074743793.jpg",
  concertCrowd: "/assets/images/bg_concert_crowd_1798074744927.jpg",
  businessProduct: "/src/assets/images/tpl_business_product_1798638637745.jpg",
  eventCelebration: "/src/assets/images/tpl_event_celebration_1798638637769.jpg",
  gamingEsports: "/src/assets/images/tpl_gaming_esports_1798638638128.jpg",
  romanticAesthetic: "/src/assets/images/tpl_romantic_aesthetic_1798638639544.jpg",
  travelLifestyle: "/src/assets/images/tpl_travel_lifestyle_1798638639917.jpg",
} as const;

export type TemplateAssetKey = keyof typeof TEMPLATE_ASSET_URLS;

export function getTemplateAssetUrl(key: string): string {
  if (key in TEMPLATE_ASSET_URLS) {
    return TEMPLATE_ASSET_URLS[key as TemplateAssetKey];
  }
  return TEMPLATE_ASSET_URLS.duskHorizon;
}
