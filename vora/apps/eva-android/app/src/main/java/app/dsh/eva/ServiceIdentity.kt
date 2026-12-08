package app.dsh.eva

import kotlinx.serialization.json.*

fun trustedServiceKey(pinned: JsonObject?, metadata: JsonObject, origin: String): JsonObject {
    val current = metadata.getValue("serviceKey").jsonObject
    if (pinned == null || DeviceCrypto.thumbprint(pinned) == DeviceCrypto.thumbprint(current)) return current
    var key = pinned
    val rotations = metadata["rotations"]?.jsonArray ?: error("SERVICE_KEY_CHANGED")
    require(rotations.size <= 32) { "SERVICE_KEY_CHANGED" }
    for (item in rotations) {
        val rotation = item.jsonObject
        if (rotation.text("from") != DeviceCrypto.thumbprint(key!!)) continue
        val proof = DeviceCrypto.verify(rotation.text("proof"), key, "eva-key-rotation+jws")
        require(proof.text("serviceOrigin") == origin && proof.text("previous") == rotation.text("from")) { "SERVICE_KEY_CHANGED" }
        key = proof.getValue("nextKey").jsonObject
    }
    require(DeviceCrypto.thumbprint(key!!) == DeviceCrypto.thumbprint(current)) { "SERVICE_KEY_CHANGED" }
    return current
}
