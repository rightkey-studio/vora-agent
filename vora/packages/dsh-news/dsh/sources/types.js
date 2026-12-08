// Adapted from AIHOT; copyright 2026 数字生命卡兹克 (MIT). See THIRD_PARTY_NOTICES.md.
class FetchError extends Error {
  status
  constructor(message, status = null) {
    super(message)
    this.status = status
  }
}
export { FetchError }
