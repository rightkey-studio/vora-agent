package app.dsh.eva

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

class RelayApi(val origin: String, val crypto: DeviceCrypto, var serviceKey: JsonObject? = null, private val onServiceKey: (JsonObject) -> Unit = {}) {
    private val closed = java.util.concurrent.atomic.AtomicBoolean(false)
    val http = OkHttpClient.Builder().connectTimeout(10,TimeUnit.SECONDS).readTimeout(10,TimeUnit.SECONDS).callTimeout(15,TimeUnit.SECONDS).followRedirects(false).followSslRedirects(false).build()
    suspend fun metadata(): JsonObject = request("/.well-known/eva-connect.json",null)
    private suspend fun request(path: String, body: JsonObject?): JsonObject = withContext(Dispatchers.IO) {
        val builder = Request.Builder().url(origin+path)
        if (body != null) builder.post(body.toString().toRequestBody("application/json".toMediaType()))
        http.newCall(builder.build()).execute().use { response ->
            val input = response.body ?: error("SERVICE_UNAVAILABLE")
            require(input.contentLength() <= 262144)
            val output = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            val stream = input.byteStream()
            while (true) {
                val count = stream.read(buffer)
                if (count < 0) break
                require(output.size() + count <= 262144)
                output.write(buffer,0,count)
            }
            val bytes = output.toByteArray()
            val result = Json.parseToJsonElement(bytes.toString(Charsets.UTF_8)).jsonObject
            if (!response.isSuccessful) error(result["error"]?.jsonObject?.get("code")?.jsonPrimitive?.content ?: "SERVICE_UNAVAILABLE")
            result
        }
    }
    suspend fun proof(action: String, body: JsonObject): String {
        val challenge = request("/v1/challenge",obj("publicJwk" to crypto.publicJwk))
        val key = trustedServiceKey(serviceKey, challenge, origin)
        if (DeviceCrypto.thumbprint(key) != DeviceCrypto.thumbprint(serviceKey!!)) { onServiceKey(key); serviceKey = key }
        require(challenge.number("expiresAt") - challenge.number("serverTime") in 1..60000)
        return crypto.sign("eva-service+jws",JsonObject(body + obj("action" to action,"serviceOrigin" to origin,"nonce" to challenge.text("nonce"),"issuedAt" to challenge.number("serverTime"))))
    }
    suspend fun call(action: String, body: JsonObject): JsonElement = request("/v1/$action",obj("proof" to proof(action,body),"publicJwk" to crypto.publicJwk)).getValue("result")
    fun close() {
        if (!closed.compareAndSet(false,true)) return
        http.dispatcher.cancelAll()
        val executor = http.dispatcher.executorService
        executor.execute { http.connectionPool.evictAll() }
        executor.shutdown()
    }
}
