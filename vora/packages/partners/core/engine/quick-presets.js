// The model an engine's quick replies start on while the user chose none, by engine ID: picked by hand for how soon it
// answers, and to be looked at again when an engine lists newer ones. It counts where the provider the chat runs on
// lists it; elsewhere the engine's own `small` does (conductor.quickRoute).
export const QUICK_PRESETS = Object.freeze({
  codex: 'gpt-6.1-terra',
  antigravity: 'gemini-helium',
  // DeepSeek V4.1 Flash, by the name that follows its versions.
  dsh: 'deepseek-flash',
  opencode: 'deepseek-v4.1-flash-free',
})
