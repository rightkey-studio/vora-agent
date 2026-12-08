package app.dsh.eva

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import okhttp3.Request
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import com.google.zxing.*
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.common.HybridBinarizer

@RunWith(AndroidJUnit4::class)
class PairingFlowTest {
    @Test fun keystoreSignaturesAndEncryptedPersistence() {
        val app=ApplicationProvider.getApplicationContext<Application>()
        val crypto=DeviceCrypto()
        val message=crypto.sign("eva-test+jws",obj("text" to "中文 / 测试", "count" to 1))
        val keys=java.security.KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
        assertNull(keys.getKey("eva.device.v1",null).encoded)
        val parts=message.split('.')
        val signature=un64(parts[2]);signature[0]=(signature[0].toInt() xor 1).toByte()
        assertThrows(IllegalArgumentException::class.java){DeviceCrypto.verify("${parts[0]}.${parts[1]}.${b64(signature)}",crypto.publicJwk,"eva-test+jws")}
        assertEquals("中文 / 测试",DeviceCrypto.verify(message,crypto.publicJwk,"eva-test+jws").text("text"))
        val vault=PairVault(app)
        vault.write(obj("phase" to "test","secret" to "private-test-value"))
        assertEquals("private-test-value",vault.read()!!.text("secret"))
        assertFalse(java.io.File(app.noBackupFilesDir,"pairing.enc").readText().contains("private-test-value"))
        vault.clear()
    }
    @Test fun formalDshPairingReconnectAndRevocation()= runBlocking {
        val app=ApplicationProvider.getApplicationContext<Application>()
        PairVault(app).clear()
        val control=RelayApi(BuildConfig.SERVICE_ORIGIN,DeviceCrypto())
        suspend fun request(path:String):JsonObject=withContext(Dispatchers.IO){
            control.http.newCall(Request.Builder().url(BuildConfig.SERVICE_ORIGIN+"/_test/"+path).header("X-Eva-Test","integration").build()).execute().use {
                check(it.isSuccessful){"fixture HTTP ${it.code}"};Json.parseToJsonElement(it.body!!.string()).jsonObject
            }
        }
        suspend fun waitFor(model:ConnectionModel,predicate:(String)->Boolean){
            try { withTimeout(45000){while(!predicate(model.status.value))delay(100)} }
            catch (e:TimeoutCancellationException) { throw AssertionError("Connection state: ${model.status.value}; phase: ${PairVault(app).read()?.get("phase")}",e) }
        }
        val model=withContext(Dispatchers.Main){ConnectionModel(app)}
        try {
            val link=request("invite").text("url")
            val matrix=QRCodeWriter().encode(link,BarcodeFormat.QR_CODE,512,512)
            val pixels=IntArray(512*512){index->if(matrix[index%512,index/512]) android.graphics.Color.BLACK else android.graphics.Color.WHITE}
            val decoded=MultiFormatReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(512,512,pixels)))).text
            assertEquals(link,decoded)
            withContext(Dispatchers.Main){model.scan(decoded)}
            waitFor(model){it=="已连接电脑"}
            assertTrue(request("status").getValue("devices").jsonArray.any{it.jsonObject["online"]?.jsonPrimitive?.boolean==true})
            val firstEpoch=PairVault(app).read()!!.number("lastEpoch")
            request("disconnect")
            withTimeout(45000){while((PairVault(app).read()?.number("lastEpoch")?:0)<=firstEpoch)delay(200)}
            waitFor(model){it=="已连接电脑"}
            request("revoke")
            waitFor(model){it.contains("失效")||it.contains("撤销")}
            assertEquals("revoked",PairVault(app).read()!!.text("phase"))
            withContext(Dispatchers.Main){model.resume()}
            delay(1500)
            assertNotEquals("已连接电脑",model.status.value)
            val next=request("invite").text("url")
            withContext(Dispatchers.Main){model.scan(next)}
            waitFor(model){it=="已连接电脑"}
            withContext(Dispatchers.Main){model.forget()}
            waitFor(model){it=="扫描电脑上的二维码"}
            assertNull(PairVault(app).read())
            withTimeout(15000){while(request("status").getValue("devices").jsonArray.any{it.jsonObject.text("state")=="active"})delay(200)}
        } finally {
            withContext(Dispatchers.Main){model.forget()}
            control.close()
        }
    }
}
