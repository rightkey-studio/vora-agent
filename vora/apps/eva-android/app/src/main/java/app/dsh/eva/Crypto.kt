package app.dsh.eva

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import kotlinx.serialization.json.*
import java.math.BigInteger
import java.security.*
import java.security.interfaces.ECPublicKey
import java.security.spec.*
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

fun obj(vararg fields: Pair<String, Any?>): JsonObject = JsonObject(fields.associate { (key, value) -> key to when(value) {
    null -> JsonNull
    is JsonElement -> value
    is Boolean -> JsonPrimitive(value)
    is Number -> JsonPrimitive(value)
    else -> JsonPrimitive(value.toString())
} })
fun JsonObject.text(key: String) = getValue(key).jsonPrimitive.content
fun JsonObject.number(key: String) = getValue(key).jsonPrimitive.long
fun b64(bytes: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
fun un64(value: String): ByteArray = Base64.getUrlDecoder().decode(value)

class DeviceCrypto {
    private val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    private val alias = "eva.device.v1"
    init {
        if (!store.containsAlias(alias)) createIdentity()
    }
    private fun createIdentity() {
        KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore").apply {
            initialize(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1")).setDigests(KeyProperties.DIGEST_SHA256).build())
        }.generateKeyPair()
    }
    fun renewIdentity() { store.deleteEntry(alias); createIdentity() }
    val publicJwk: JsonObject get() {
        val key = store.getCertificate(alias).publicKey as ECPublicKey
        fun coordinate(value: BigInteger) = b64(value.toByteArray().takeLast(32).toByteArray().let { ByteArray(32-it.size)+it })
        return obj("kty" to "EC", "crv" to "P-256", "x" to coordinate(key.w.affineX), "y" to coordinate(key.w.affineY))
    }
    fun sign(type: String, payload: JsonObject): String {
        val header = b64(obj("alg" to "ES256", "typ" to type).toString().toByteArray())
        val body = b64(JsonObject(payload + ("protocol" to JsonPrimitive("eva-mobile/1"))).toString().toByteArray())
        val bytes = "$header.$body".toByteArray(Charsets.US_ASCII)
        val signature = Signature.getInstance("SHA256withECDSA").apply { initSign(store.getKey(alias, null) as PrivateKey); update(bytes) }.sign()
        return "$header.$body.${b64(derToRaw(signature))}"
    }
    companion object {
        fun thumbprint(key: JsonObject): String {
            validateKey(key)
            val canonical = obj("crv" to key.text("crv"), "kty" to key.text("kty"), "x" to key.text("x"), "y" to key.text("y"))
            return b64(MessageDigest.getInstance("SHA-256").digest(canonical.toString().toByteArray()))
        }
        private fun validateKey(key: JsonObject) {
            require(key.keys == setOf("kty", "crv", "x", "y") && key.text("kty") == "EC" && key.text("crv") == "P-256")
            require(un64(key.text("x")).size == 32 && un64(key.text("y")).size == 32)
        }
        fun verify(token: String, key: JsonObject, type: String): JsonObject {
            require(token.length <= 32768); validateKey(key)
            val parts = token.split('.'); require(parts.size == 3)
            val header = Json.parseToJsonElement(un64(parts[0]).toString(Charsets.UTF_8)).jsonObject
            require(header.keys == setOf("alg", "typ") && header.text("alg") == "ES256" && header.text("typ") == type)
            val parameters = AlgorithmParameters.getInstance("EC").apply { init(ECGenParameterSpec("secp256r1")) }.getParameterSpec(ECParameterSpec::class.java)
            val publicKey = KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(ECPoint(BigInteger(1, un64(key.text("x"))), BigInteger(1, un64(key.text("y")))), parameters))
            val verified = Signature.getInstance("SHA256withECDSA").apply { initVerify(publicKey); update("${parts[0]}.${parts[1]}".toByteArray(Charsets.US_ASCII)) }.verify(rawToDer(un64(parts[2])))
            require(verified) { "INVALID_SIGNATURE" }
            val raw = un64(parts[1]).toString(Charsets.UTF_8)
            val result = Json.parseToJsonElement(raw).jsonObject
            require(result.toString() == raw && result.text("protocol") == "eva-mobile/1")
            return result
        }
        private fun derToRaw(der: ByteArray): ByteArray {
            require(der.size in 8..72 && der[0] == 0x30.toByte() && der[1].toInt() == der.size-2 && der[2] == 2.toByte())
            val rLength = der[3].toInt() and 255
            val sOffset = 4 + rLength; require(der[sOffset] == 2.toByte())
            val sLength = der[sOffset+1].toInt() and 255
            require(sOffset + 2 + sLength == der.size)
            fun fixed(bytes: ByteArray): ByteArray { val v = bytes.dropWhile { it == 0.toByte() }.toByteArray(); require(v.size <= 32); return ByteArray(32-v.size)+v }
            return fixed(der.copyOfRange(4,sOffset)) + fixed(der.copyOfRange(sOffset+2,der.size))
        }
        private fun rawToDer(raw: ByteArray): ByteArray {
            require(raw.size == 64)
            fun integer(bytes: ByteArray): ByteArray {
                var value = bytes.dropWhile { it == 0.toByte() }.toByteArray()
                if (value.isEmpty()) value = byteArrayOf(0)
                if ((value[0].toInt() and 128) != 0) value = byteArrayOf(0)+value
                return byteArrayOf(2,value.size.toByte())+value
            }
            val body = integer(raw.copyOfRange(0,32))+integer(raw.copyOfRange(32,64))
            return byteArrayOf(0x30,body.size.toByte())+body
        }
    }
}

class PairVault(context: Context) {
    private val file = AtomicFile(java.io.File(context.noBackupFilesDir, "pairing.enc"))
    private val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    private val alias = "eva.storage.v1"
    init {
        if (!store.containsAlias(alias)) KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    fun read(): JsonObject? {
        if (!file.baseFile.exists()) return null
        val raw = file.readFully(); require(raw.size in 29..65536)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE,store.getKey(alias,null) as SecretKey,GCMParameterSpec(128,raw.copyOfRange(0,12))) }
        return Json.parseToJsonElement(cipher.doFinal(raw.copyOfRange(12,raw.size)).toString(Charsets.UTF_8)).jsonObject
    }
    fun write(record: JsonObject) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE,store.getKey(alias,null) as SecretKey) }
        val stream = file.startWrite()
        try { stream.write(cipher.iv+cipher.doFinal(record.toString().toByteArray())); file.finishWrite(stream) }
        catch (e: Exception) { file.failWrite(stream); throw e }
    }
    fun clear() = file.delete()
}
