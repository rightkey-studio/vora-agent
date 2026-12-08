/** Product version every Vora Agent build publishes. VORA-PATCH(product-version) */
export const PRODUCT_VERSION: string

/** Upstream DeepSeek Harness tag and commit this release is based on. */
export const PRODUCT_UPSTREAM: { readonly tag: string, readonly commit: string }

/** Directory where vora/scripts/pack-plugins.mjs leaves the preinstalled plugin tarballs. */
export const PRODUCT_PLUGIN_TARBALLS: string
