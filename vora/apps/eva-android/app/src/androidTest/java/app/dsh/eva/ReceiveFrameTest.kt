package app.dsh.eva

import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.coroutines.CoroutineContext

@RunWith(AndroidJUnit4::class)
class ReceiveFrameTest {
    @Test fun replySurvivesDelayedContinuationBeyondTick() = runBlocking<Unit> {
        val queued = LinkedBlockingQueue<Runnable>()
        val paused = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) { queued.add(block) }
        }
        val channel = Channel<Int>(1)
        val received = async(paused) { channel.receiveFrameOrTick(100) }
        queued.poll(2, TimeUnit.SECONDS)!!.run()
        assertTrue(channel.trySend(42).isSuccess)
        delay(250)
        queued.poll(2, TimeUnit.SECONDS)!!.run()
        assertEquals(42, received.await())
        assertNull(channel.receiveFrameOrTick(5))
        assertTrue(channel.trySend(43).isSuccess)
        assertEquals(43, channel.receiveFrameOrTick(100))
        channel.close()
    }
}
