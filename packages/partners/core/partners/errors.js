// Every refusal carries a stable code for callers and a message fit to show users.
export class PartnerError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'PartnerError'
    this.code = code
  }
}
