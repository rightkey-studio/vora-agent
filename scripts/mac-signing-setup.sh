#!/bin/bash
# Prepare a disposable macOS runner to sign and notarize: import the Developer ID certificate into a keychain of its own
# and pass the identity and the notarization key to the later steps through GITHUB_ENV. For CI only: it changes the
# keychain search list and leaves the files in RUNNER_TEMP, which the runner discards with the machine.
set -euo pipefail

: "${RUNNER_TEMP:?}" "${GITHUB_ENV:?}"
for name in VORA_MACOS_CERTIFICATE VORA_MACOS_CERTIFICATE_PASSWORD VORA_MACOS_NOTARY_KEY VORA_MACOS_NOTARY_KEY_ID VORA_MACOS_NOTARY_ISSUER_ID; do
  if [ -z "${!name:-}" ]; then echo "::error::repository secret $name is not set (vora/docs/mac-signing.md)"; exit 1; fi
done
umask 077

keychain="$RUNNER_TEMP/vora-signing.keychain-db"
password=$(openssl rand -hex 24)
security create-keychain -p "$password" "$keychain"
security set-keychain-settings "$keychain" # no automatic lock during a long build
security unlock-keychain -p "$password" "$keychain"
printf %s "$VORA_MACOS_CERTIFICATE" | base64 --decode > "$RUNNER_TEMP/vora-signing.p12"
security import "$RUNNER_TEMP/vora-signing.p12" -k "$keychain" -P "$VORA_MACOS_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
rm "$RUNNER_TEMP/vora-signing.p12"
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$keychain" > /dev/null
# codesign finds identities only in keychains on the search list.
keychains=("$keychain")
while IFS= read -r line; do keychains+=("$line"); done < <(security list-keychains -d user | sed -n 's/^ *"\(.*\)"$/\1/p')
security list-keychains -d user -s "${keychains[@]}"

# electron-builder refuses a name that still has its "Developer ID Application:" prefix.
identity=$(security find-identity -v -p codesigning "$keychain" | sed -n 's/.*"Developer ID Application: \(.*\)"$/\1/p' | head -1)
if [ -z "$identity" ]; then
  echo "::error::the certificate holds no valid \"Developer ID Application\" identity with its private key"; exit 1
fi
printf '%s\n' "$VORA_MACOS_NOTARY_KEY" > "$RUNNER_TEMP/vora-notary.p8"
{
  echo "VORA_MACOS_SIGNING_IDENTITY=$identity"
  echo "APPLE_API_KEY=$RUNNER_TEMP/vora-notary.p8"
  echo "APPLE_API_KEY_ID=$VORA_MACOS_NOTARY_KEY_ID"
  echo "APPLE_API_ISSUER=$VORA_MACOS_NOTARY_ISSUER_ID"
} >> "$GITHUB_ENV"
echo "signing as $identity"
