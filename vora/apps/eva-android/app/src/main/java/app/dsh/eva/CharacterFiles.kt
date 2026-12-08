package app.dsh.eva

import android.content.Context
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import java.io.File
import java.security.MessageDigest

data class Character(val directory: File?, val manifest: JsonObject)
data class CompanionState(val connected: Boolean = false, val character: Character? = null, val message: String = "等待电脑连接", val voice: JsonObject = obj())

class CharacterFiles(private val context: Context) {
    private val root = File(context.cacheDir, "eva-character")
    fun clear() { root.deleteRecursively() }
    suspend fun bundled(): Character = withContext(Dispatchers.IO) {
        val manifest = context.assets.open("preview-character.json").bufferedReader().use { Json.parseToJsonElement(it.readText()).jsonObject }
        Character(null, manifest)
    }
    suspend fun download(peer: VoicePeer, manifest: JsonObject): Character = withContext(Dispatchers.IO) {
        require(manifest.number("version") == 1L && Regex("[a-f0-9]{64}").matches(manifest.text("revision")))
        val resources = manifest.getValue("resources").jsonArray
        require(resources.size in 1..256)
        val directory = File(root, manifest.text("revision")); directory.mkdirs()
        var total = 0L
        val paths = mutableSetOf<String>()
        try {
            for (resource in resources) {
                ensureActive()
                val item = resource.jsonObject; val path = item.text("path"); val size = item.number("size")
                require(path.length < 512 && path.split('/').all { Regex("[A-Za-z0-9_-][A-Za-z0-9_.-]*").matches(it) } && paths.add(path))
                require(path.substringAfterLast('.') in setOf("json", "moc3", "png", "jpg", "webp"))
                require(size in 1..33554432 && Regex("[a-f0-9]{64}").matches(item.text("sha256")))
                total += size; require(total <= 100663296)
                val file = File(directory, path); file.parentFile!!.mkdirs()
                val packaged = try { context.assets.open(path) } catch (_: java.io.FileNotFoundException) { null }
                if (packaged != null) {
                    packaged.use { input -> file.outputStream().use { input.copyTo(it) } }
                    if (file.length() == size && file.inputStream().use { input ->
                        val hash = MessageDigest.getInstance("SHA-256")
                        val buffer = ByteArray(8192)
                        while (true) { val count = input.read(buffer); if (count < 0) break; hash.update(buffer, 0, count) }
                        hash.digest().joinToString("") { "%02x".format(it) }
                    } == item.text("sha256")) continue
                }
                val digest = MessageDigest.getInstance("SHA-256")
                var offset = 0
                file.outputStream().use { output ->
                    while (offset < size) {
                        val bytes = peer.chunk(path, offset)
                        require(offset + bytes.size <= size)
                        output.write(bytes); digest.update(bytes); offset += bytes.size
                    }
                }
                require(digest.digest().joinToString("") { "%02x".format(it) } == item.text("sha256"))
            }
            require(manifest.text("entry") in paths)
            Character(directory, manifest)
        } catch (e: Exception) { directory.deleteRecursively(); throw e }
    }
}
