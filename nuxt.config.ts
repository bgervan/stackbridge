// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxt/eslint'],
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    // Override with NUXT_DB_URL. The Anthropic API key is read by the SDK from ANTHROPIC_API_KEY
    // (or `ant auth login`) and never passes through app config.
    dbUrl: 'file:.data/stackbridge.db',
    // live | off | chaos (random failures, to demo and test the fallback path). NUXT_LLM_MODE
    llmMode: 'live',
    // NUXT_ANTHROPIC_MODEL
    anthropicModel: 'claude-opus-5-5',
    // Per-request timeout for LLM calls in ms. NUXT_LLM_TIMEOUT_MS
    llmTimeoutMs: 45000,
  },
  compatibilityDate: '2025-07-15',
  typescript: { strict: true },
  eslint: { config: { stylistic: true } },
})
